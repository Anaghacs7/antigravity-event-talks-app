document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const btnRefresh = document.getElementById('btn-refresh');
    const btnRetry = document.getElementById('btn-retry');
    const searchInput = document.getElementById('search-input');
    const categoryFilters = document.getElementById('category-filters');
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const notesStream = document.getElementById('notes-stream');
    
    // Tweet Drawer Elements
    const tweetDrawer = document.getElementById('tweet-drawer');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const selectionCountLabel = document.getElementById('selection-count');
    const charCountLabel = document.getElementById('char-count');
    const btnPostTweet = document.getElementById('btn-post-tweet');
    const btnCloseDrawer = document.getElementById('btn-close-drawer');

    // Global State
    let allUpdates = []; // Parsed individual updates
    let selectedUpdate = null;
    let activeCategory = 'all';
    let searchQuery = '';

    // Initialize Lucide Icons
    lucide.createIcons();

    // Event Listeners
    btnRefresh.addEventListener('click', fetchReleaseNotes);
    btnRetry.addEventListener('click', fetchReleaseNotes);
    searchInput.addEventListener('input', handleSearch);
    categoryFilters.addEventListener('click', handleCategoryFilter);
    btnCloseDrawer.addEventListener('click', closeTweetDrawer);
    btnPostTweet.addEventListener('click', postTweet);
    tweetTextarea.addEventListener('input', updateCharCounter);

    // Initial load
    fetchReleaseNotes();

    // Fetch feed from Flask API
    async function fetchReleaseNotes() {
        showLoading(true);
        showError(false);
        closeTweetDrawer();
        
        // Spin the refresh button icon
        const refreshIcon = btnRefresh.querySelector('.icon-refresh');
        if (refreshIcon) refreshIcon.classList.add('spinning');
        btnRefresh.disabled = true;

        try {
            const response = await fetch('/api/release-notes');
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            const data = await response.json();
            
            // Parse entries to split combined HTML into separate updates
            allUpdates = parseFeedEntries(data.entries);
            renderUpdates();
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showError(true, error.message);
        } finally {
            showLoading(false);
            if (refreshIcon) refreshIcon.classList.remove('spinning');
            btnRefresh.disabled = false;
        }
    }

    // Helper: Parse combined Entry HTML content into individual update cards
    function parseFeedEntries(entries) {
        const parsedList = [];
        let idCounter = 0;

        entries.forEach(entry => {
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = entry.content;

            let currentCategory = 'Update';
            let currentContentHtml = '';

            // Iterate over children nodes in the content HTML
            Array.from(tempDiv.childNodes).forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'H3') {
                    // Save previous update if content exists
                    if (currentContentHtml.trim() !== '') {
                        parsedList.push({
                            id: `update-${idCounter++}`,
                            category: currentCategory,
                            content: currentContentHtml,
                            date: entry.title,
                            link: entry.link
                        });
                    }
                    currentCategory = node.textContent.trim();
                    currentContentHtml = '';
                } else {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        currentContentHtml += node.outerHTML;
                    } else if (node.nodeType === Node.TEXT_NODE) {
                        currentContentHtml += node.textContent;
                    }
                }
            });

            // Add the last section
            if (currentContentHtml.trim() !== '') {
                parsedList.push({
                    id: `update-${idCounter++}`,
                    category: currentCategory,
                    content: currentContentHtml,
                    date: entry.title,
                    link: entry.link
                });
            }
        });

        return parsedList;
    }

    // Strip HTML to get clean text
    function stripHtml(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        return doc.body.textContent || "";
    }

    // Render Updates in UI
    function renderUpdates() {
        notesStream.innerHTML = '';
        
        // Filter updates
        const filtered = allUpdates.filter(update => {
            const matchesCategory = activeCategory === 'all' || 
                (activeCategory === 'breaking' && (update.category.toLowerCase() === 'breaking' || update.category.toLowerCase() === 'issue')) ||
                update.category.toLowerCase() === activeCategory;
            
            const cleanText = stripHtml(update.content).toLowerCase();
            const matchesSearch = searchQuery === '' || 
                cleanText.includes(searchQuery) || 
                update.category.toLowerCase().includes(searchQuery) ||
                update.date.toLowerCase().includes(searchQuery);

            return matchesCategory && matchesSearch;
        });

        if (filtered.length === 0) {
            notesStream.innerHTML = `
                <div class="loading-state">
                    <p>No release notes match your criteria.</p>
                </div>
            `;
            return;
        }

        // Group filtered updates by Date for sectioning
        const groupedByDate = {};
        filtered.forEach(update => {
            if (!groupedByDate[update.date]) {
                groupedByDate[update.date] = [];
            }
            groupedByDate[update.date].push(update);
        });

        // Generate HTML structure
        for (const date in groupedByDate) {
            // Add date divider
            const dateDivider = document.createElement('div');
            dateDivider.className = 'date-divider';
            dateDivider.textContent = date;
            notesStream.appendChild(dateDivider);

            // Add cards for that date
            groupedByDate[date].forEach(update => {
                const card = document.createElement('article');
                const isSelected = selectedUpdate && selectedUpdate.id === update.id;
                card.className = `update-card ${isSelected ? 'selected' : ''}`;
                card.dataset.id = update.id;

                const categoryClass = update.category.toLowerCase();
                
                card.innerHTML = `
                    <div class="card-header">
                        <div class="card-meta">
                            <div class="card-checkbox" title="Select to Tweet">
                                <i data-lucide="check"></i>
                            </div>
                            <span class="badge ${categoryClass}">${update.category}</span>
                        </div>
                        <button class="btn-tweet-card" title="Tweet Immediately">
                            <i data-lucide="twitter"></i>
                        </button>
                    </div>
                    <div class="card-content">
                        ${update.content}
                    </div>
                `;

                // Event listener to select card
                card.addEventListener('click', (e) => {
                    // If click is on the direct tweet button, tweet immediately
                    if (e.target.closest('.btn-tweet-card')) {
                        tweetImmediately(update);
                        return;
                    }
                    toggleSelection(update);
                });

                notesStream.appendChild(card);
            });
        }

        // Re-run Lucide parser to render new icons
        lucide.createIcons();
    }

    // Toggle card selection
    function toggleSelection(update) {
        if (selectedUpdate && selectedUpdate.id === update.id) {
            selectedUpdate = null;
            closeTweetDrawer();
        } else {
            selectedUpdate = update;
            openTweetDrawer(update);
        }
        
        // Update styling of all cards
        document.querySelectorAll('.update-card').forEach(card => {
            if (card.dataset.id === (selectedUpdate ? selectedUpdate.id : '')) {
                card.classList.add('selected');
            } else {
                card.classList.remove('selected');
            }
        });
    }

    // Show selection and construct default Tweet preview in bottom drawer
    function openTweetDrawer(update) {
        tweetDrawer.classList.add('open');
        selectionCountLabel.textContent = "1 Update Selected";

        // Create standard Twitter share text
        const prefix = `BigQuery [${update.category}] (${update.date}): `;
        const url = update.link;
        const cleanContent = stripHtml(update.content)
            .replace(/\s+/g, ' ')
            .trim();

        // Calculate available text length: 280 max - prefix - url - spaces - ellipsis
        const maxLength = 280 - prefix.length - url.length - 4;
        let snippet = cleanContent;
        if (cleanContent.length > maxLength) {
            snippet = cleanContent.substring(0, maxLength - 3) + '...';
        }

        tweetTextarea.value = `${prefix}${snippet} ${url}`;
        updateCharCounter();
    }

    function closeTweetDrawer() {
        tweetDrawer.classList.remove('open');
        selectedUpdate = null;
        document.querySelectorAll('.update-card').forEach(card => card.classList.remove('selected'));
    }

    function updateCharCounter() {
        const len = tweetTextarea.value.length;
        charCountLabel.textContent = len;
        
        if (len > 280) {
            charCountLabel.parentElement.classList.add('warning');
            btnPostTweet.disabled = true;
            btnPostTweet.style.opacity = 0.5;
        } else {
            charCountLabel.parentElement.classList.remove('warning');
            btnPostTweet.disabled = false;
            btnPostTweet.style.opacity = 1;
        }
    }

    // Launch Twitter intent for selected update in bottom drawer
    function postTweet() {
        const text = encodeURIComponent(tweetTextarea.value);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${text}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    }

    // Quick Tweet helper (bypasses bottom drawer text customization)
    function tweetImmediately(update) {
        const prefix = `BigQuery [${update.category}] (${update.date}): `;
        const url = update.link;
        const cleanContent = stripHtml(update.content)
            .replace(/\s+/g, ' ')
            .trim();

        const maxLength = 280 - prefix.length - url.length - 4;
        let snippet = cleanContent;
        if (cleanContent.length > maxLength) {
            snippet = cleanContent.substring(0, maxLength - 3) + '...';
        }

        const text = encodeURIComponent(`${prefix}${snippet} ${url}`);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${text}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    }

    // Handles Search filtering
    function handleSearch(e) {
        searchQuery = e.target.value.toLowerCase().trim();
        renderUpdates();
    }

    // Handles Category filtering
    function handleCategoryFilter(e) {
        if (!e.target.classList.contains('filter-btn')) return;

        // Toggle active button
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        e.target.classList.add('active');

        activeCategory = e.target.dataset.category;
        renderUpdates();
    }

    // UI State management helpers
    function showLoading(show) {
        if (show) {
            loadingState.classList.remove('hidden');
            notesStream.classList.add('hidden');
        } else {
            loadingState.classList.add('hidden');
            notesStream.classList.remove('hidden');
        }
    }

    function showError(show, msg = '') {
        if (show) {
            errorState.classList.remove('hidden');
            notesStream.classList.add('hidden');
            errorMessage.textContent = msg;
        } else {
            errorState.classList.add('hidden');
            notesStream.classList.remove('hidden');
        }
    }
});
