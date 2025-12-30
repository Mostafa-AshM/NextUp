/**
 * =============================================================================
 * NEXTUP APPLICATION CONTROLLER
 * Phase: 2 (Backend Integration & Refactoring)
 * * SECTIONS:
 * 1. CONFIGURATION & STATE
 * 2. INITIALIZATION (Entry Point)
 * 3. AUTHENTICATION MODULE (Flicker Fix & Logic)
 * 4. ROUTING MODULE (Page Detection)
 * 5. SEARCH ENGINE (TypeAhead & Smart Filters)
 * 6. CORE UI (Card Generation & Infinite Scroll)
 * 7. WATCHLIST MODULE (Database Persistence)
 * 8. UTILITIES
 * =============================================================================
 */

/* =============================================================================
   1. CONFIGURATION & STATE
   ============================================================================= */
const CONFIG = {
    API_KEY: '85e026c3f1395dc4365763585ca76cc7',
    IMG_BASE: 'https://image.tmdb.org/t/p/w500',
    IMG_BASE_ORIGINAL: 'https://image.tmdb.org/t/p/original',
    ENDPOINTS: {
        LOGIN: 'api/login.php',
        REGISTER: 'api/register.php',
        LOGOUT: 'api/logout.php',
        SESSION: 'api/check_session.php',
        WATCHLIST: 'api/watchlist.php',
        FAVORITES: 'api/favorites.php',
        CUSTOM_LISTS: 'api/custom_lists.php'
    },
    // Regex for Password: Min 6 chars, at least one letter and one number
    REGEX_PASSWORD: /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{6,}$/
};

// Application State
const state = {
    isLoggedIn: false,
    user: {
        id: localStorage.getItem('nextup_userid'),
        name: localStorage.getItem('nextup_username')
    },
    view: {
        type: localStorage.getItem('nextup_type') || 'movie',
        page: 1,
        isLoading: false,
        searchQuery: '',
        genreId: null,
        searchMode: 'text', // 'text' or 'genre'
        searchRequestId: 0
    }
};

const GENRE_MAP = {
    'action': 28, 'adventure': 12, 'animation': 16, 'comedy': 35,
    'crime': 80, 'documentary': 99, 'drama': 18, 'family': 10751,
    'fantasy': 14, 'history': 36, 'horror': 27, 'music': 10402,
    'mystery': 9648, 'romance': 10749, 'scifi': 878, 'sci-fi': 878,
    'science fiction': 878, 'tv movie': 10770, 'thriller': 53,
    'war': 10752, 'western': 37
};

/* =============================================================================
   2. GLOBAL EVENT LISTENERS SETUP
   ============================================================================= */
function initGlobalListeners() {
    // Navbar: Login Button - Opens modal or redirects to profile
    const navLogin = document.getElementById('nav-login');
    if (navLogin) {
        navLogin.addEventListener('click', (e) => {
            e.preventDefault();
            if (state.isLoggedIn) window.location.href = 'profile.html';
            else AuthModule.openModal('login');
        });
    }

    // Navbar: Watchlist Guard - Require login before accessing watchlist
    document.querySelectorAll('a[href="watchlist.html"]').forEach(link => {
        link.addEventListener('click', (e) => {
            if (!state.isLoggedIn) {
                e.preventDefault();
                AuthModule.openModal('login');
            }
        });
    });

    // Profile: Logout
    document.getElementById('profile-logout-btn')?.addEventListener('click', AuthModule.logout);

    // Modal: Close & Switch
    document.getElementById('modal-close-btn')?.addEventListener('click', AuthModule.closeModal);
    document.querySelectorAll('.js-auth-switch').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            AuthModule.toggleView(link.getAttribute('data-view'));
        });
    });
    window.addEventListener('click', (e) => {
        if (e.target === document.getElementById('auth-modal')) AuthModule.closeModal();
    });

    // Movie/TV Toggle Buttons - Switch between movie and TV show views
    document.getElementById('btn-movie')?.addEventListener('click', () => CoreUI.switchType('movie'));
    document.getElementById('btn-tv')?.addEventListener('click', () => CoreUI.switchType('tv'));
}

/* =============================================================================
   3. AUTHENTICATION MODULE
   ============================================================================= */
const AuthModule = {
    // Check server if session is actually valid
    verifySession: async () => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.SESSION);
            const data = await res.json();

            if (data.logged_in) {
                state.isLoggedIn = true;
                state.user.id = data.user_id;
                state.user.name = data.username;
                // Sync LocalStorage
                localStorage.setItem('nextup_userid', data.user_id);
                localStorage.setItem('nextup_username', data.username);
                AuthModule.updateNavbarUI(data.username);
            } else {
                // Session expired or invalid
                state.isLoggedIn = false;
                localStorage.removeItem('nextup_userid');
                localStorage.removeItem('nextup_username');
                AuthModule.updateNavbarUI(null);
            }
        } catch (e) {
            console.error("Session check failed", e);
        }
    },

    updateNavbarUI: (username) => {
        const navLogin = document.getElementById('nav-login');
        if (!navLogin) return;

        if (username) {
            navLogin.innerText = `Hi, ${username}`;
            navLogin.classList.remove('btn-login-red');
            navLogin.style.color = "#e50914";
            navLogin.style.fontWeight = "bold";
        } else {
            navLogin.innerText = "Login";
            navLogin.classList.add('btn-login-red');
            navLogin.style.color = ""; // reset
        }
    },

    logout: () => {
        DetailsModule.showConfirmModal(
            'Confirm Logout',
            'Are you sure you want to log out?',
            (confirmed) => {
                if (confirmed) {
                    fetch(CONFIG.ENDPOINTS.LOGOUT).then(() => {
                        localStorage.removeItem('nextup_username');
                        localStorage.removeItem('nextup_userid');
                        window.location.href = 'index.html';
                    });
                }
            }
        );
    },

    openModal: (view = 'login') => {
        const modal = document.getElementById('auth-modal');
        if (modal) {
            modal.style.display = 'flex';
            AuthModule.toggleView(view);
        }
    },

    closeModal: () => {
        document.getElementById('auth-modal').style.display = 'none';
    },

    toggleView: (view) => {
        $('#login-error').hide();
        $('#signup-error').hide();
        if (view === 'signup') {
            $('#modal-login-view').hide();
            $('#modal-signup-view').show();
        } else {
            $('#modal-signup-view').hide();
            $('#modal-login-view').show();
        }
    }
};

// jQuery Form Handlers (only attach if forms exist)
$(function () {
    // Login Submission
    const loginForm = $('#login-form');
    if (loginForm.length) {
        loginForm.on('submit', function (e) {
            e.preventDefault();
            const errorDiv = $('#login-error');
            errorDiv.hide();

            $.ajax({
                url: CONFIG.ENDPOINTS.LOGIN,
                type: 'POST',
                data: $(this).serialize(),
                dataType: 'json',
                success: function (response) {
                    if (response.success) {
                        // Update State immediately
                        state.isLoggedIn = true;
                        state.user.name = response.username;
                        localStorage.setItem('nextup_username', response.username);
                        localStorage.setItem('nextup_userid', response.user_id);
                        location.reload();
                    } else {
                        errorDiv.text(response.message).show();
                    }
                },
                error: function () { errorDiv.text("Connection Failed.").show(); }
            });
        });
    }

    // Signup Submission (With Regex Validation)
    const signupForm = $('#signup-form');
    if (signupForm.length) {
        signupForm.on('submit', function (e) {
            e.preventDefault();
            const errorDiv = $('#signup-error');
            errorDiv.hide();

            const password = $(this).find('input[name="password"]').val();

            // Rubric Requirement: Client-Side Regex Validation
            if (!CONFIG.REGEX_PASSWORD.test(password)) {
                errorDiv.text("Password must be 6+ chars and contain a number.").show();
                return;
            }

            $.ajax({
                url: CONFIG.ENDPOINTS.REGISTER,
                type: 'POST',
                data: $(this).serialize(),
                dataType: 'json',
                success: function (response) {
                    if (response.success) {
                        alert('Account created! Please Sign In.');
                        AuthModule.toggleView('login');
                    } else {
                        errorDiv.text(response.message).show();
                    }
                },
                error: function () { errorDiv.text("Signup Failed.").show(); }
            });
        });
    }
});

/* =============================================================================
   4. ROUTING MODULE
   ============================================================================= */
const RoutingModule = {
    dispatch: () => {
        const path = window.location.pathname;
        const pageId = document.body.getAttribute('id') || '';

        // 1. Home Page
        if (document.getElementById('container-trending')) {
            CoreUI.updateToggleUI();
            HomeModule.load();
        }
        // 2. Details Page
        else if (document.getElementById('details-title')) {
            const params = new URLSearchParams(window.location.search);
            DetailsModule.load(params.get('id'), params.get('type') || 'movie');
        }
        // 3. Search Page
        else if (document.getElementById('search-input')) {
            SearchModule.init();
        }
        // 4. Section/Infinite Page
        else if (document.getElementById('infinite-container')) {
            SectionModule.init();
        }
        // 5. Watchlist Page
        else if (document.getElementById('watchlist-movies')) {
            // Watchlist requires verifying session first, which happens in background.
            // We use a slight delay or wait for verifySession to complete usually,
            // but for simplicity we rely on the state check inside displayWatchlist
            setTimeout(WatchlistModule.display, 300);
        }
        // 6. Profile Page
        else if (document.getElementById('profile-username')) {
            const storedName = localStorage.getItem('nextup_username');
            if (storedName) document.getElementById('profile-username').innerText = storedName;
            else window.location.href = 'index.html';
        }
    }
};

/* =============================================================================
   5. SEARCH MODULE
   ============================================================================= */
const SearchModule = {
    init: () => {
        const input = $('#search-input');
        let debounceTimer;

        // TypeAhead (Live Search)
        input.on('input', function () {
            const term = $(this).val().trim();
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => SearchModule.trigger(term), 500);
        });

        // Form Submit
        $('#search-form').on('submit', (e) => {
            e.preventDefault();
            SearchModule.trigger(input.val().trim());
        });

        // Infinite Scroll for Search
        $(window).on('scroll', function () {
            if ($(window).scrollTop() + $(window).height() >= $(document).height() - 300) {
                if (state.view.searchQuery && !state.view.isLoading) {
                    state.view.page++;
                    SearchModule.fetchResults();
                }
            }
        });
    },

    trigger: (term) => {
        state.view.searchQuery = term;
        state.view.page = 1;
        state.view.isLoading = false;
        state.view.searchMode = 'text';
        state.view.genreId = null;
        state.view.searchRequestId++;
        $('#search-results-container').empty();

        if (term.length > 0) SearchModule.fetchResults();
    },

    fetchResults: async () => {
        if (state.view.isLoading) return;
        state.view.isLoading = true;

        const currentReqId = state.view.searchRequestId;
        const container = document.getElementById('search-results-container');
        const term = state.view.searchQuery.toLowerCase();

        // Detect Smart Mode (Genre)
        if (state.view.page === 1 && GENRE_MAP[term]) {
            state.view.searchMode = 'genre';
            state.view.genreId = GENRE_MAP[term];
        }

        let url = '';
        if (state.view.searchMode === 'genre') {
            url = `https://api.themoviedb.org/3/discover/${state.view.type}?api_key=${CONFIG.API_KEY}&with_genres=${state.view.genreId}&page=${state.view.page}&include_adult=false`;
        } else {
            url = `https://api.themoviedb.org/3/search/multi?api_key=${CONFIG.API_KEY}&query=${state.view.searchQuery}&page=${state.view.page}&include_adult=false`;
        }

        try {
            const res = await fetch(url);
            const data = await res.json();
            if (state.view.searchRequestId !== currentReqId) return;

            if (!data.results || data.results.length === 0) {
                if (state.view.page === 1) container.innerHTML = '<p>No results found.</p>';
            } else {
                data.results.forEach(item => {
                    if (item.media_type !== 'person' && CoreUI.isSafe(item)) {
                        CoreUI.createCard(item, container);
                    }
                });
            }
        } catch (e) {
            console.error(e);
        } finally {
            state.view.isLoading = false;
        }
    }
};

/* =============================================================================
   6. CORE UI & HOME
   ============================================================================= */
const CoreUI = {
    switchType: (type) => {
        state.view.type = type;
        localStorage.setItem('nextup_type', type);
        CoreUI.updateToggleUI();
        HomeModule.load();
    },

    updateToggleUI: () => {
        const btnMovie = document.getElementById('btn-movie');
        const btnTV = document.getElementById('btn-tv');
        if (!btnMovie) return;

        if (state.view.type === 'movie') {
            btnMovie.classList.add('active');
            btnTV.classList.remove('active');
        } else {
            btnTV.classList.add('active');
            btnMovie.classList.remove('active');
        }
    },

    createCard: (item, container) => {
        if (!item.poster_path) return;

        const card = document.createElement('div');
        card.classList.add('media-card');
        const title = item.title || item.name;
        // Determine type: if search 'multi', use item.media_type, else use global state type
        const type = item.media_type || state.view.type;

        card.innerHTML = `
            <img src="${CONFIG.IMG_BASE + item.poster_path}" alt="${title}">
            <h3>${title}</h3>
            <p>⭐ ${item.vote_average ? item.vote_average.toFixed(1) : 'N/A'}</p>
        `;
        card.addEventListener('click', () => {
            window.location.href = `details.html?id=${item.id}&type=${type}`;
        });
        container.appendChild(card);
    },

    isSafe: (item) => !item.adult
};

const HomeModule = {
    load: () => {
        HomeModule.fetchRow(`trending/${state.view.type}/week`, 'container-trending');
        const newEp = state.view.type === 'movie' ? 'movie/now_playing' : 'tv/on_the_air';
        HomeModule.fetchRow(newEp, 'container-new');

        // Row 3: Action & Adventure (different genre IDs for movies vs TV)
        const actionGenre = state.view.type === 'movie' ? 28 : 10759;
        HomeModule.fetchRow(`discover/${state.view.type}?with_genres=${actionGenre}`, 'container-action');

        // Row 4: Animation (same ID for both)
        HomeModule.fetchRow(`discover/${state.view.type}?with_genres=16`, 'container-animation');

        // Setup horizontal scroll buttons
        document.querySelectorAll('.js-scroll-btn').forEach(btn => {
            // Clone to remove old listeners if re-initializing
            const newBtn = btn.cloneNode(true);
            btn.parentNode.replaceChild(newBtn, btn);
            newBtn.addEventListener('click', () => {
                const target = document.getElementById(newBtn.getAttribute('data-target'));
                target.scrollBy({ left: parseInt(newBtn.getAttribute('data-amount')), behavior: 'smooth' });
            });
        });

        // Setup "See More" links
        document.querySelectorAll('.js-see-more').forEach(link => {
            link.href = `section.html?category=${link.getAttribute('data-category')}&type=${state.view.type}`;
        });
    },

    fetchRow: async (endpoint, containerId) => {
        const container = document.getElementById(containerId);
        if (!container) return;
        container.innerHTML = '';

        const joiner = endpoint.includes('?') ? '&' : '?';
        const res = await fetch(`https://api.themoviedb.org/3/${endpoint}${joiner}api_key=${CONFIG.API_KEY}&include_adult=false`);
        const data = await res.json();

        if (data.results) {
            data.results.forEach(item => CoreUI.createCard(item, container));
        }
    }
};

const SectionModule = {
    init: () => {
        const params = new URLSearchParams(window.location.search);
        const category = params.get('category');
        const type = params.get('type');

        // Add null check to prevent errors
        if (!category || !type) {
            console.error('Missing category or type parameter');
            document.getElementById('section-title').innerText = 'Explore';
            return;
        }

        // Reset page counter for fresh load
        state.view.page = 1;

        // Format category name properly
        const categoryNames = {
            'trending': 'Trending Now',
            'new': 'New Releases',
            'action': 'Action & Adventure',
            'animation': 'Animation'
        };

        const categoryDisplay = categoryNames[category] || category.toUpperCase();
        const typeDisplay = type === 'movie' ? 'Movies' : 'TV Shows';

        document.getElementById('section-title').innerText = `${categoryDisplay} (${typeDisplay})`;

        // Logic for loading infinite section content is similar to search but specific endpoints
        // Simplified for this refactor to just call loadMore
        SectionModule.loadMore(category, type);

        window.addEventListener('scroll', () => {
            if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 500) {
                SectionModule.loadMore(category, type);
            }
        });
    },

    loadMore: async (category, type) => {
        if (state.view.isLoading) return;
        state.view.isLoading = true;
        document.getElementById('loading-indicator').style.display = 'block';

        let endpoint = '';
        if (category === 'trending') endpoint = `trending/${type}/week`;
        else if (category === 'new') endpoint = (type === 'movie' ? 'movie/now_playing' : 'tv/on_the_air');
        else if (category === 'action') {
            const actionGenre = type === 'movie' ? 28 : 10759;
            endpoint = `discover/${type}?with_genres=${actionGenre}`;
        }
        else if (category === 'animation') endpoint = `discover/${type}?with_genres=16`;

        // If endpoint is still empty, log error
        if (!endpoint) {
            console.error('Unknown category:', category);
            state.view.isLoading = false;
            document.getElementById('loading-indicator').style.display = 'none';
            return;
        }

        const joiner = endpoint.includes('?') ? '&' : '?';
        const fullUrl = `https://api.themoviedb.org/3/${endpoint}${joiner}api_key=${CONFIG.API_KEY}&page=${state.view.page}&include_adult=false`;

        console.log('Fetching:', fullUrl); // Debug log

        const res = await fetch(fullUrl);
        const data = await res.json();

        if (data.results) {
            data.results.forEach(item => CoreUI.createCard(item, document.getElementById('infinite-container')));
            state.view.page++;
        } else {
            console.error('No results in response:', data);
        }

        state.view.isLoading = false;
        document.getElementById('loading-indicator').style.display = 'none';
    }
};

/* =============================================================================
   7. DETAILS & WATCHLIST
   ============================================================================= */
const DetailsModule = {
    currentData: null,
    currentType: null,

    load: async (id, type) => {
        DetailsModule.currentType = type;
        const res = await fetch(`https://api.themoviedb.org/3/${type}/${id}?api_key=${CONFIG.API_KEY}`);
        const data = await res.json();
        DetailsModule.currentData = data;

        if (data.adult) {
            alert("Restricted Content");
            window.location.href = 'index.html';
            return;
        }

        // Set backdrop
        if (data.backdrop_path) {
            const backdropContainer = document.getElementById('backdrop-container');
            backdropContainer.style.backgroundImage = `url(${CONFIG.IMG_BASE_ORIGINAL + data.backdrop_path})`;
            backdropContainer.style.backgroundSize = 'cover';
            backdropContainer.style.backgroundPosition = 'center';
        }

        document.getElementById('details-poster').src = CONFIG.IMG_BASE + data.poster_path;
        document.getElementById('details-title').innerText = data.title || data.name;
        document.getElementById('details-date').innerText = data.release_date || data.first_air_date;
        document.getElementById('details-rating').innerText = `⭐ ${data.vote_average.toFixed(1)}`;
        document.getElementById('details-overview').innerText = data.overview;
        if (data.tagline) document.getElementById('details-tagline').innerText = `"${data.tagline}"`;

        // Load cast
        DetailsModule.loadCast(id, type);

        // Setup buttons
        DetailsModule.setupWatchlistBtn(data, type);
        DetailsModule.setupFavoritesBtn(data, type);
        DetailsModule.setupAddToListBtn(data, type);
    },

    loadCast: async (id, type) => {
        try {
            const res = await fetch(`https://api.themoviedb.org/3/${type}/${id}/credits?api_key=${CONFIG.API_KEY}`);
            const data = await res.json();
            const castGrid = document.getElementById('cast-grid');
            castGrid.innerHTML = '';

            if (data.cast && data.cast.length > 0) {
                // Show first 10 cast members
                data.cast.slice(0, 10).forEach(actor => {
                    const castCard = document.createElement('div');
                    castCard.classList.add('cast-card');

                    const imgHtml = actor.profile_path
                        ? `<img src="${CONFIG.IMG_BASE + actor.profile_path}" alt="${actor.name}">`
                        : `<div class="cast-placeholder">👤</div>`;

                    castCard.innerHTML = `
                        ${imgHtml}
                        <h4>${actor.name}</h4>
                        <p>${actor.character}</p>
                    `;
                    castGrid.appendChild(castCard);
                });
            } else {
                castGrid.innerHTML = '<p style="color: #999;">No cast information available</p>';
            }
        } catch (e) {
            console.error('Failed to load cast:', e);
            document.getElementById('cast-grid').innerHTML = '<p style="color: #999;">Failed to load cast</p>';
        }
    },

    setupWatchlistBtn: async (data, type) => {
        const btn = document.getElementById('add-watchlist-btn');
        if (!btn) return;

        // Check if exists
        if (state.isLoggedIn) {
            const exists = await WatchlistModule.check(data.id);
            if (exists) {
                btn.innerText = '✓ In Watchlist';
                btn.classList.add('btn-added');
            }
        }

        btn.onclick = async () => {
            if (!state.isLoggedIn) {
                AuthModule.openModal();
                return;
            }

            // Check if already in watchlist
            const exists = await WatchlistModule.check(data.id);

            if (exists) {
                // Remove from watchlist
                const success = await WatchlistModule.remove(data.id, type);
                if (success) {
                    btn.innerText = 'Add to Watchlist';
                    btn.classList.remove('btn-added');
                    btn.disabled = false;
                }
            } else {
                // Add to watchlist
                const success = await WatchlistModule.add({
                    tmdb_id: data.id,
                    media_type: type,
                    title: data.title || data.name,
                    poster_path: data.poster_path,
                    vote_average: data.vote_average
                });
                if (success) {
                    btn.innerText = '✓ In Watchlist';
                    btn.classList.add('btn-added');
                }
            }
        };
    },

    setupFavoritesBtn: async (data, type) => {
        const btn = document.getElementById('add-favorites-btn');
        if (!btn) return;

        // Check if exists
        if (state.isLoggedIn) {
            const exists = await DetailsModule.checkFavorite(data.id, type);
            if (exists) {
                btn.innerText = '♥ Favorited';
                btn.classList.add('btn-favorited');
            }
        }

        btn.onclick = async () => {
            if (!state.isLoggedIn) {
                AuthModule.openModal();
                return;
            }

            // Check if already favorited
            const exists = await DetailsModule.checkFavorite(data.id, type);

            if (exists) {
                // Remove from favorites
                const success = await DetailsModule.removeFromFavorites(data.id, type);
                if (success) {
                    btn.innerText = '♥ Add to Favorites';
                    btn.classList.remove('btn-favorited');
                    btn.disabled = false;
                }
            } else {
                // Add to favorites
                const success = await DetailsModule.addToFavorites({
                    tmdb_id: data.id,
                    media_type: type,
                    title: data.title || data.name,
                    poster_path: data.poster_path,
                    vote_average: data.vote_average
                });

                if (success) {
                    btn.innerText = '♥ Favorited';
                    btn.classList.add('btn-favorited');
                }
            }
        };
    },

    setupAddToListBtn: (data, type) => {
        const btn = document.getElementById('add-to-list-btn');
        const dropdown = document.getElementById('lists-dropdown');
        if (!btn || !dropdown) return;

        btn.onclick = async () => {
            if (!state.isLoggedIn) {
                AuthModule.openModal();
                return;
            }

            // Toggle dropdown
            const isVisible = dropdown.style.display === 'block';
            dropdown.style.display = isVisible ? 'none' : 'block';

            if (!isVisible) {
                await DetailsModule.loadUserLists();
            }
        };

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!btn.contains(e.target) && !dropdown.contains(e.target)) {
                dropdown.style.display = 'none';
            }
        });
    },

    loadUserLists: async () => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS + '?action=get_all');
            const data = await res.json();
            const content = document.getElementById('lists-dropdown-content');

            if (data.success && data.lists.length > 0) {
                content.innerHTML = '';
                data.lists.forEach(list => {
                    const listItem = document.createElement('div');
                    listItem.classList.add('list-item-option');
                    listItem.innerHTML = `${list.name} <span style="color: #999;">(${list.item_count} items)</span>`;
                    listItem.onclick = () => DetailsModule.addToCustomList(list.id, list.name);
                    content.appendChild(listItem);
                });

                // Add "Create New List" button
                const createBtn = document.createElement('button');
                createBtn.classList.add('create-new-list-btn');
                createBtn.innerText = '+ Create New List';
                createBtn.onclick = () => DetailsModule.createNewList();
                content.appendChild(createBtn);
            } else {
                content.innerHTML = `
                    <p style="color: #999; padding: 10px; text-align: center;">No lists yet</p>
                    <button class="create-new-list-btn" onclick="DetailsModule.createNewList()">+ Create New List</button>
                `;
            }
        } catch (e) {
            console.error('Failed to load lists:', e);
            DetailsModule.showAlertModal('Error', 'Failed to load user lists.');
        }
    },

    addToCustomList: async (listId, listName) => {
        const data = DetailsModule.currentData;
        const type = DetailsModule.currentType;

        const formData = new FormData();
        formData.append('action', 'add_item');
        formData.append('list_id', listId);
        formData.append('tmdb_id', data.id);
        formData.append('media_type', type);
        formData.append('title', data.title || data.name);
        formData.append('poster_path', data.poster_path);
        formData.append('vote_average', data.vote_average);

        try {
            const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS, {
                method: 'POST',
                body: formData
            });
            const result = await res.json();

            if (result.success) {
                document.getElementById('lists-dropdown').style.display = 'none';
                DetailsModule.showAlertModal('Success', `"${data.title || data.name}" added to "${listName}".`);
            } else {
                DetailsModule.showAlertModal('Error', result.message || 'Failed to add item to list.');
            }
        } catch (e) {
            console.error('Failed to add to list:', e);
            DetailsModule.showAlertModal('Error', 'Failed to add item to list.');
        }
    },

    createNewList: () => {
        DetailsModule.showPromptModal('Create New List', 'Enter list name:', async (listName) => {
            if (!listName || listName.trim() === '') {
                DetailsModule.showAlertModal('Error', 'List name cannot be empty.');
                return;
            }

            const formData = new FormData();
            formData.append('action', 'create');
            formData.append('name', listName.trim());

            try {
                const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS, {
                    method: 'POST',
                    body: formData
                });
                const result = await res.json();

                if (result.success) {
                    DetailsModule.showAlertModal('Success', `List "${listName.trim()}" created!`);
                    await DetailsModule.loadUserLists();
                } else {
                    DetailsModule.showAlertModal('Error', result.message || 'Failed to create list.');
                }
            } catch (e) {
                console.error('Failed to create list:', e);
                DetailsModule.showAlertModal('Error', 'Failed to create list.');
            }
        });
    },

    checkFavorite: async (tmdbId, mediaType) => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.FAVORITES);
            const data = await res.json();
            return data.success && data.favorites.some(f =>
                parseInt(f.tmdb_id) === parseInt(tmdbId) && f.media_type === mediaType
            );
        } catch { return false; }
    },

    addToFavorites: async (item) => {
        const formData = new FormData();
        formData.append('action', 'add');
        for (const key in item) formData.append(key, item[key]);

        try {
            const res = await fetch(CONFIG.ENDPOINTS.FAVORITES, { method: 'POST', body: formData });
            const data = await res.json();
            if (data.success) {
                return true;
            } else {
                return false;
            }
        } catch (e) {
            console.error('Failed to add to favorites:', e);
            return false;
        }
    },

    removeFromFavorites: async (tmdbId, mediaType) => {
        const formData = new FormData();
        formData.append('action', 'remove');
        formData.append('tmdb_id', tmdbId);
        formData.append('media_type', mediaType);

        try {
            const res = await fetch(CONFIG.ENDPOINTS.FAVORITES, { method: 'POST', body: formData });
            const data = await res.json();
            return data.success;
        } catch (e) {
            console.error('Failed to remove from favorites:', e);
            return false;
        }
    },

    markAdded: (btn, text) => {
        btn.innerText = text;
        btn.classList.add('btn-added');
        btn.disabled = true;
    },

    showPromptModal: (title, message, callback) => {
        const modal = document.createElement('div');
        modal.classList.add('custom-modal');
        modal.innerHTML = `
            <div class="custom-modal-content">
                <h3>${title}</h3>
                <input type="text" id="modal-input" placeholder="${message}">
                <div class="custom-modal-buttons">
                    <button class="btn-cancel">Cancel</button>
                    <button class="btn-confirm">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const input = modal.querySelector('#modal-input');
        const confirmBtn = modal.querySelector('.btn-confirm');
        const cancelBtn = modal.querySelector('.btn-cancel');

        input.focus();

        const handleConfirm = () => {
            const value = input.value.trim();
            modal.remove();
            if (value) callback(value);
        };

        const handleCancel = () => {
            modal.remove();
        };

        confirmBtn.onclick = handleConfirm;
        cancelBtn.onclick = handleCancel;
        input.onkeypress = (e) => {
            if (e.key === 'Enter') handleConfirm();
            if (e.key === 'Escape') handleCancel();
        };
        modal.onclick = (e) => {
            if (e.target === modal) handleCancel();
        };
    },

    showAlertModal: (title, message) => {
        const modal = document.createElement('div');
        modal.classList.add('custom-modal');
        modal.innerHTML = `
            <div class="custom-modal-content">
                <h3>${title}</h3>
                <p style="color: #ccc; margin-bottom: 20px;">${message}</p>
                <div class="custom-modal-buttons">
                    <button class="btn-confirm">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const confirmBtn = modal.querySelector('.btn-confirm');

        const handleClose = () => {
            modal.remove();
        };

        confirmBtn.onclick = handleClose;
        modal.onclick = (e) => {
            if (e.target === modal) handleClose();
        };
        document.addEventListener('keydown', function escHandler(e) {
            if (e.key === 'Escape') {
                handleClose();
                document.removeEventListener('keydown', escHandler);
            }
        });
    },

    showToast: (message, type = 'success') => {
        const toast = document.createElement('div');
        toast.classList.add('toast-notification');
        toast.classList.add(`toast-${type}`);
        toast.innerText = message;

        document.body.appendChild(toast);

        // Trigger animation
        setTimeout(() => toast.classList.add('show'), 10);

        // Remove after 3 seconds
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    },

    showConfirmModal: (title, message, callback) => {
        const overlay = document.createElement('div');
        overlay.className = 'custom-modal-overlay';
        overlay.innerHTML = `
            <div class="custom-modal">
                <h2>${title}</h2>
                <p>${message}</p>
                <div class="custom-modal-buttons">
                    <button class="btn-cancel">Cancel</button>
                    <button class="btn-confirm">OK</button>
                </div>
            </div>
        `;
        document.body.appendChild(overlay);

        const handleClose = (confirmed) => {
            overlay.remove();
            if (callback) callback(confirmed);
        };

        overlay.querySelector('.btn-cancel').onclick = () => handleClose(false);
        overlay.querySelector('.btn-confirm').onclick = () => handleClose(true);
        overlay.onclick = (e) => { if (e.target === overlay) handleClose(false); };

        document.addEventListener('keydown', function escHandler(e) {
            if (e.key === 'Escape') {
                handleClose(false);
                document.removeEventListener('keydown', escHandler);
            }
        });
    }
};

const WatchlistModule = {
    check: async (tmdbId) => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.WATCHLIST);
            const data = await res.json();
            return data.success && data.results.some(m => parseInt(m.tmdb_id) === parseInt(tmdbId));
        } catch { return false; }
    },

    add: async (item) => {
        const formData = new FormData();
        formData.append('action', 'add');
        for (const key in item) formData.append(key, item[key]);

        const res = await fetch(CONFIG.ENDPOINTS.WATCHLIST, { method: 'POST', body: formData });
        const data = await res.json();
        return data.success;
    },

    remove: async (tmdbId) => {
        const formData = new FormData();
        formData.append('action', 'remove');
        formData.append('tmdb_id', tmdbId);
        const res = await fetch(CONFIG.ENDPOINTS.WATCHLIST, { method: 'POST', body: formData });
        const data = await res.json();
        if (data.success) {
            DetailsModule.showToast('Removed from watchlist', 'success');
            WatchlistModule.display(); // Refresh UI
        }
        return data.success;
    },

    display: async () => {
        const movieCon = document.getElementById('watchlist-movies');
        const tvCon = document.getElementById('watchlist-tv');
        if (!movieCon || !tvCon) return;

        movieCon.innerHTML = '';
        tvCon.innerHTML = '';

        if (!state.isLoggedIn) {
            movieCon.innerHTML = `
                <div style="grid-column:1/-1; text-align:center; padding:40px;">
                    <p style="color:#ccc; margin-bottom:20px;">Please log in to view your watchlist.</p>
                    <button class="auth-btn" style="width:auto;" onclick="AuthModule.openModal('login')">Log In</button>
                </div>`;
            return;
        }

        try {
            const res = await fetch(CONFIG.ENDPOINTS.WATCHLIST);
            const data = await res.json();

            if (!data.results || data.results.length === 0) {
                movieCon.innerHTML = '<p style="color:#777;">Your watchlist is empty.</p>';
                WatchlistModule.updateStats(0, 0, 0);
                return;
            }

            let hasM = false, hasT = false;
            let movieCount = 0, tvCount = 0;

            data.results.forEach(item => {
                const card = document.createElement('div');
                card.classList.add('media-card');
                card.innerHTML = `
                    <img src="${CONFIG.IMG_BASE + item.poster_path}">
                    <h3>${item.title}</h3>
                    <p>⭐ ${Number(item.vote_average).toFixed(1)}</p>
                    <button class="btn-remove">Remove</button>
                `;

                // Add Remove Event
                const btn = card.querySelector('.btn-remove');
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    WatchlistModule.remove(item.tmdb_id);
                });

                // Add Nav Event
                card.addEventListener('click', (e) => {
                    if (e.target !== btn) window.location.href = `details.html?id=${item.tmdb_id}&type=${item.media_type}`;
                });

                if (item.media_type === 'tv') {
                    tvCon.appendChild(card);
                    hasT = true;
                    tvCount++;
                } else {
                    movieCon.appendChild(card);
                    hasM = true;
                    movieCount++;
                }
            });

            if (!hasM) movieCon.innerHTML = '<p style="color:#777;">No movies saved.</p>';
            if (!hasT) tvCon.innerHTML = '<p style="color:#777;">No TV shows saved.</p>';

            // Update stats
            WatchlistModule.updateStats(data.results.length, movieCount, tvCount);

        } catch (e) { console.error(e); }
    },

    updateStats: (total, movies, shows) => {
        const totalEl = document.getElementById('total-items');
        const moviesEl = document.getElementById('total-movies');
        const showsEl = document.getElementById('total-shows');

        if (totalEl) totalEl.textContent = total;
        if (moviesEl) moviesEl.textContent = movies;
        if (showsEl) showsEl.textContent = shows;
    }
};

/* =============================================================================
   8. PROFILE PAGE MODULE
   ============================================================================= */
const ProfileModule = {
    init: () => {
        // Load profile data from backend
        ProfileModule.loadProfile();

        // Bio Edit Functionality
        const editBtn = document.getElementById('edit-bio-btn');
        const saveBtn = document.getElementById('save-bio-btn');
        const cancelBtn = document.getElementById('cancel-bio-btn');
        const bioText = document.getElementById('bio-text');
        const bioInput = document.getElementById('bio-input');
        const bioActions = document.querySelector('.bio-actions');

        if (editBtn) {
            editBtn.addEventListener('click', () => {
                bioText.style.display = 'none';
                bioInput.style.display = 'block';
                bioActions.style.display = 'flex';
                editBtn.style.display = 'none';
                bioInput.focus();
            });
        }

        if (saveBtn) {
            saveBtn.addEventListener('click', async () => {
                const newBio = bioInput.value.trim();
                await ProfileModule.updateBio(newBio);
            });
        }

        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                ProfileModule.cancelEdit();
            });
        }

        // Profile picture upload
        const avatarWrapper = document.querySelector('.profile-avatar-wrapper');
        if (avatarWrapper) {
            avatarWrapper.addEventListener('click', () => {
                // Create hidden file input
                const fileInput = document.createElement('input');
                fileInput.type = 'file';
                fileInput.accept = 'image/jpeg,image/png,image/gif,image/webp';
                fileInput.onchange = (e) => ProfileModule.uploadProfilePicture(e.target.files[0]);
                fileInput.click();
            });
        }

        // Load favorites
        ProfileModule.loadFavorites();

        // Add Show/Movie buttons - navigate to search
        const addShowBtn = document.getElementById('add-show-btn');
        const addMovieBtn = document.getElementById('add-movie-btn');

        if (addShowBtn) {
            addShowBtn.addEventListener('click', () => {
                localStorage.setItem('nextup_type', 'tv');
                window.location.href = 'search.html';
            });
        }

        if (addMovieBtn) {
            addMovieBtn.addEventListener('click', () => {
                localStorage.setItem('nextup_type', 'movie');
                window.location.href = 'search.html';
            });
        }
    },

    loadProfile: async () => {
        try {
            const res = await fetch('api/profile.php');
            const data = await res.json();

            if (data.success) {
                const user = data.user;

                // Update bio
                const bioText = document.getElementById('bio-text');
                const bioInput = document.getElementById('bio-input');
                if (user.bio) {
                    if (bioText) bioText.textContent = user.bio;
                    if (bioInput) bioInput.value = user.bio;
                }

                // Update profile picture
                if (user.profile_picture) {
                    const avatar = document.getElementById('profile-avatar');
                    if (avatar) avatar.src = user.profile_picture;
                }
            }
        } catch (e) {
            console.error('Failed to load profile:', e);
        }
    },

    updateBio: async (bio) => {
        try {
            const formData = new FormData();
            formData.append('action', 'update_bio');
            formData.append('bio', bio);

            const res = await fetch('api/profile.php', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                const bioText = document.getElementById('bio-text');
                if (bioText) bioText.textContent = bio;
                ProfileModule.cancelEdit();
            } else {
                alert(data.message || 'Failed to update bio');
            }
        } catch (e) {
            console.error('Failed to update bio:', e);
            alert('Failed to update bio');
        }
    },

    uploadProfilePicture: async (file) => {
        if (!file) return;

        const formData = new FormData();
        formData.append('action', 'upload_picture');
        formData.append('profile_picture', file);

        try {
            const res = await fetch('api/profile.php', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                const avatar = document.getElementById('profile-avatar');
                if (avatar) avatar.src = data.profile_picture;
                DetailsModule.showToast('Profile picture updated!', 'success');
                // Reload profile to show new picture
                ProfileModule.loadProfile();
            } else {
                DetailsModule.showToast(data.message || 'Failed to upload picture', 'error');
            }
        } catch (e) {
            console.error('Upload failed:', e);
            DetailsModule.showToast('Upload failed', 'error');
        }
    },

    loadFavorites: async () => {
        try {
            const res = await fetch('api/favorites.php');
            const data = await res.json();

            if (data.success && data.favorites.length > 0) {
                const showsGrid = document.getElementById('favorite-shows-grid');
                const moviesGrid = document.getElementById('favorite-movies-grid');

                if (showsGrid) showsGrid.innerHTML = '';
                if (moviesGrid) moviesGrid.innerHTML = '';

                let hasShows = false, hasMovies = false;

                data.favorites.forEach(item => {
                    const card = ProfileModule.createFavoriteCard(item);

                    if (item.media_type === 'tv' && showsGrid) {
                        showsGrid.appendChild(card);
                        hasShows = true;
                    } else if (item.media_type === 'movie' && moviesGrid) {
                        moviesGrid.appendChild(card);
                        hasMovies = true;
                    }
                });

                // Show placeholders if no items
                if (!hasShows && showsGrid) {
                    showsGrid.innerHTML = `
                        <div class="favorite-item-placeholder">
                            <div class="placeholder-icon">📺</div>
                            <p>Add your favorite TV shows</p>
                            <small>Click "Add Show" to get started</small>
                        </div>`;
                }

                if (!hasMovies && moviesGrid) {
                    moviesGrid.innerHTML = `
                        <div class="favorite-item-placeholder">
                            <div class="placeholder-icon">🎬</div>
                            <p>Add your favorite movies</p>
                            <small>Click "Add Movie" to get started</small>
                        </div>`;
                }
            }
        } catch (e) {
            console.error('Failed to load favorites:', e);
        }
    },

    createFavoriteCard: (item) => {
        const card = document.createElement('div');
        card.classList.add('media-card', 'favorite-card');
        card.innerHTML = `
            <img src="${CONFIG.IMG_BASE + item.poster_path}" alt="${item.title}">
            <h3>${item.title}</h3>
            <p>⭐ ${Number(item.vote_average).toFixed(1)}</p>
            <button class="btn-remove-fav">Remove</button>
        `;

        // Remove button
        const removeBtn = card.querySelector('.btn-remove-fav');
        removeBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            await ProfileModule.removeFavorite(item.tmdb_id, item.media_type);
        });

        // Navigate to details
        card.addEventListener('click', (e) => {
            if (e.target !== removeBtn) {
                window.location.href = `details.html?id=${item.tmdb_id}&type=${item.media_type}`;
            }
        });

        return card;
    },

    removeFavorite: async (tmdbId, mediaType) => {
        try {
            const formData = new FormData();
            formData.append('action', 'remove');
            formData.append('tmdb_id', tmdbId);
            formData.append('media_type', mediaType);

            const res = await fetch('api/favorites.php', {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                DetailsModule.showToast('Removed from favorites', 'success');
                ProfileModule.loadFavorites();
            } else {
                DetailsModule.showToast('Failed to remove from favorites', 'error');
            }
        } catch (e) {
            console.error('Failed to remove favorite:', e);
            DetailsModule.showToast('Failed to remove from favorites', 'error');
        }
    },

    cancelEdit: () => {
        const editBtn = document.getElementById('edit-bio-btn');
        const bioText = document.getElementById('bio-text');
        const bioInput = document.getElementById('bio-input');
        const bioActions = document.querySelector('.bio-actions');

        bioText.style.display = 'block';
        bioInput.style.display = 'none';
        bioActions.style.display = 'none';
        editBtn.style.display = 'inline-block';
    }
};

/* =============================================================================
   9. CUSTOM LISTS MODULE (Profile Page)
   ============================================================================= */
const CustomListsModule = {
    init: () => {
        const createBtn = document.getElementById('create-list-btn');
        if (createBtn) {
            createBtn.addEventListener('click', CustomListsModule.createList);
        }
        CustomListsModule.loadLists();
    },

    loadLists: async () => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS + '?action=get_all');
            const data = await res.json();
            const container = document.getElementById('my-lists-container');

            if (data.success && data.lists.length > 0) {
                container.innerHTML = '';
                // Filter out default watchlist (is_default = 1)
                const customLists = data.lists.filter(list => list.is_default != 1);

                if (customLists.length > 0) {
                    customLists.forEach(list => {
                        container.appendChild(CustomListsModule.createListCard(list));
                    });
                } else {
                    container.innerHTML = `
                        <div class="favorite-item-placeholder">
                            <div class="placeholder-icon">📋</div>
                            <p>Create custom lists</p>
                            <small>Organize your favorite content</small>
                        </div>
                    `;
                }
            } else {
                container.innerHTML = `
                    <div class="favorite-item-placeholder">
                        <div class="placeholder-icon">📋</div>
                        <p>Create custom lists</p>
                        <small>Organize your favorite content</small>
                    </div>
                `;
            }
        } catch (e) {
            console.error('Failed to load lists:', e);
        }
    },

    createListCard: (list) => {
        const card = document.createElement('div');
        card.classList.add('list-card');

        card.innerHTML = `
            <div class="list-card-header">
                <h3>${list.name}</h3>
                <span class="list-card-count">${list.item_count} items</span>
            </div>
            <div class="list-card-actions">
                <button class="list-btn-small" data-list-id="${list.id}">View</button>
                ${list.is_default == 1 ? '' : `<button class="list-btn-small" data-list-id="${list.id}">Rename</button>`}
                ${list.is_default == 1 ? '' : `<button class="list-btn-small list-btn-delete" data-list-id="${list.id}">Delete</button>`}
            </div>
        `;

        // Add event listeners
        const buttons = card.querySelectorAll('.list-btn-small');
        buttons[0].onclick = (e) => {
            e.stopPropagation();
            CustomListsModule.viewList(list.id, list.name);
        };
        // Only add rename/delete listeners if buttons exist (i.e., not default watchlist)
        if (list.is_default != 1) {
            buttons[1].onclick = (e) => {
                e.stopPropagation();
                CustomListsModule.renameList(list.id, list.name);
            };
            buttons[2].onclick = (e) => {
                e.stopPropagation();
                CustomListsModule.deleteList(list.id, list.name);
            };
        }

        return card;
    },

    createList: () => {
        DetailsModule.showPromptModal('Create New List', 'Enter list name:', async (name) => {
            if (!name || name.trim() === '') return;

            const formData = new FormData();
            formData.append('action', 'create');
            formData.append('name', name.trim());

            try {
                const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS, {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();

                if (data.success) {
                    CustomListsModule.loadLists();
                }
            } catch (e) {
                console.error('Failed to create list:', e);
            }
        });
    },

    viewList: async (listId, listName) => {
        try {
            const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS + `?action=get_items&list_id=${listId}`);
            const data = await res.json();

            if (data.success) {
                if (data.items.length === 0) {
                    alert(`"${listName}" is empty. Add items from the details page!`);
                } else {
                    // Create a simple modal to show list items
                    const modal = document.createElement('div');
                    modal.style.cssText = `
                        position: fixed; top: 0; left: 0; width: 100%; height: 100%;
                        background: rgba(0,0,0,0.9); z-index: 2000; overflow-y: auto;
                        padding: 40px 20px; display: flex; justify-content: center; align-items: flex-start;
                    `;

                    const content = document.createElement('div');
                    content.style.cssText = `
                        background: #181818; padding: 30px; border-radius: 10px;
                        max-width: 1200px; width: 100%; position: relative; max-height: 80vh; overflow-y: auto;
                    `;

                    // Add custom scrollbar styling
                    const style = document.createElement('style');
                    style.textContent = `
                        .list-modal-content::-webkit-scrollbar {
                            width: 10px;
                        }
                        .list-modal-content::-webkit-scrollbar-track {
                            background: #0a0a0a;
                            border-radius: 5px;
                        }
                        .list-modal-content::-webkit-scrollbar-thumb {
                            background: #e50914;
                            border-radius: 5px;
                        }
                        .list-modal-content::-webkit-scrollbar-thumb:hover {
                            background: #ff0a16;
                        }
                    `;
                    document.head.appendChild(style);
                    content.classList.add('list-modal-content');

                    content.innerHTML = `
                        <h2 style="color: white; margin-top: 0;">${listName}</h2>
                        <div class="media-grid" id="list-items-grid"></div>
                    `;

                    modal.appendChild(content);
                    document.body.appendChild(modal);

                    // Click outside to close
                    modal.onclick = (e) => {
                        if (e.target === modal) modal.remove();
                    };

                    const grid = content.querySelector('#list-items-grid');
                    data.items.forEach(item => {
                        const card = document.createElement('div');
                        card.classList.add('media-card');
                        card.innerHTML = `
                            <img src="${CONFIG.IMG_BASE + item.poster_path}" alt="${item.title}">
                            <h3>${item.title}</h3>
                            <p>⭐ ${Number(item.vote_average).toFixed(1)}</p>
                        `;
                        card.onclick = () => {
                            window.location.href = `details.html?id=${item.tmdb_id}&type=${item.media_type}`;
                        };
                        grid.appendChild(card);
                    });

                    modal.onclick = (e) => {
                        if (e.target === modal) modal.remove();
                    };
                }
            }
        } catch (e) {
            console.error('Failed to load list items:', e);
            alert('Failed to load list');
        }
    },

    renameList: (listId, currentName) => {
        DetailsModule.showPromptModal('Rename List', 'Enter new name:', async (newName) => {
            if (!newName || newName.trim() === '' || newName === currentName) return;

            const formData = new FormData();
            formData.append('action', 'rename');
            formData.append('list_id', listId);
            formData.append('name', newName.trim());

            try {
                const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS, {
                    method: 'POST',
                    body: formData
                });
                const data = await res.json();

                if (data.success) {
                    CustomListsModule.loadLists();
                }
            } catch (e) {
                console.error('Failed to rename list:', e);
            }
        });
    },

    deleteList: (listId, listName) => {
        DetailsModule.showAlertModal('Confirm Delete', `Are you sure you want to delete "${listName}"? This cannot be undone.`);
        // Override the OK button to actually delete
        setTimeout(() => {
            const modal = document.querySelector('.custom-modal');
            if (modal) {
                const confirmBtn = modal.querySelector('.btn-confirm');
                confirmBtn.onclick = async () => {
                    modal.remove();
                    await CustomListsModule.performDelete(listId);
                };
            }
        }, 10);
    },

    performDelete: async (listId) => {

        const formData = new FormData();
        formData.append('action', 'delete');
        formData.append('list_id', listId);

        try {
            const res = await fetch(CONFIG.ENDPOINTS.CUSTOM_LISTS, {
                method: 'POST',
                body: formData
            });
            const data = await res.json();

            if (data.success) {
                CustomListsModule.loadLists();
            }
        } catch (e) {
            console.error('Failed to delete list:', e);
        }
    }
};

// Initialize Profile Module when on profile page
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('profile-username')) {
        ProfileModule.init();
        CustomListsModule.init();
    }
});

/* =============================================================================
   MAIN INITIALIZATION (Entry Point) - Must be at end after all modules defined
   ============================================================================= */
document.addEventListener('DOMContentLoaded', () => {
    // 1. Immediate UI Update (Fixes Login Flicker)
    if (state.user.name) {
        state.isLoggedIn = true;
        AuthModule.updateNavbarUI(state.user.name);
    }

    // 2. Background Session Verification
    AuthModule.verifySession();

    // 3. Setup Global Event Listeners
    initGlobalListeners();

    // 4. Handle Page Routing
    RoutingModule.dispatch();
});