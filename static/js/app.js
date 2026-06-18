/**
 * BigQuery Release Notes Dashboard - Frontend controller
 */

document.addEventListener('DOMContentLoaded', () => {
  // --- State Variables ---
  let allItems = []; // List of all parsed individual release items
  let activeFilter = 'all';
  let searchQuery = '';

  // --- DOM Elements ---
  const refreshBtn = document.getElementById('refresh-btn');
  const refreshIcon = document.getElementById('refresh-icon');
  const themeToggleBtn = document.getElementById('theme-toggle-btn');
  const lastUpdatedTime = document.getElementById('last-updated-time');
  const searchInput = document.getElementById('search-input');
  const clearSearchBtn = document.getElementById('clear-search-btn');
  const filterPills = document.querySelectorAll('.filter-pill');
  const statsCards = document.querySelectorAll('.stat-card');
  const timelineContainer = document.getElementById('releases-timeline');
  
  // State Containers
  const loadingState = document.getElementById('loading-state');
  const errorState = document.getElementById('error-state');
  const errorMessage = document.getElementById('error-message');
  const emptyState = document.getElementById('empty-state');
  
  // Action triggers
  const retryBtn = document.getElementById('retry-btn');
  const resetFiltersBtn = document.getElementById('reset-filters-btn');

  // Stats Counters
  const statTotal = document.getElementById('stat-total');
  const statFeatures = document.getElementById('stat-features');
  const statAnnouncements = document.getElementById('stat-announcements');
  const statBreaking = document.getElementById('stat-breaking');
  const statIssues = document.getElementById('stat-issues');

  // --- Theme Initializer ---
  function initTheme() {
    const savedTheme = localStorage.getItem('bq-theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
  
  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('bq-theme', newTheme);
  }

  // --- XML Entry Parser ---
  /**
   * Parses single entry content and splits it into individual typed items
   */
  function parseReleaseEntry(entry) {
    if (!entry.content) return [];
    
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${entry.content}</div>`, 'text/html');
    const root = doc.body.firstChild;
    if (!root) return [];

    const children = Array.from(root.children);
    const subItems = [];
    let currentType = null;
    let currentNodes = [];

    children.forEach((child) => {
      // Release feeds group items with <h3> tag representing the type
      if (child.tagName === 'H3') {
        if (currentNodes.length > 0) {
          subItems.push({
            type: currentType || 'General',
            contentHtml: currentNodes.map(n => n.outerHTML).join('')
          });
          currentNodes = [];
        }
        currentType = child.textContent.trim();
      } else {
        currentNodes.push(child);
      }
    });

    // Handle last section
    if (currentNodes.length > 0 || subItems.length === 0) {
      subItems.push({
        type: currentType || 'General',
        contentHtml: currentNodes.map(n => n.outerHTML).join('') || entry.content
      });
    }

    return subItems.map((item, idx) => {
      // Normalize type name mapping
      let normType = item.type;
      const lowerType = item.type.toLowerCase();
      if (lowerType.includes('feature')) normType = 'Feature';
      else if (lowerType.includes('announcement')) normType = 'Announcement';
      else if (lowerType.includes('breaking')) normType = 'Breaking';
      else if (lowerType.includes('issue')) normType = 'Issue';
      else if (lowerType.includes('change')) normType = 'Change';
      else normType = 'General';

      return {
        id: `${entry.id}-${idx}`,
        feedId: entry.id,
        date: entry.title, // feed entries titles are human-readable dates
        updated: entry.updated,
        link: entry.link,
        type: normType,
        originalType: item.type,
        contentHtml: item.contentHtml
      };
    });
  }

  // --- Fetch API Feed Data ---
  async function fetchReleases(forceRefresh = false) {
    setLoadingState(true);
    setErrorState(false);
    
    try {
      const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
      const response = await fetch(url);
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result = await response.json();
      
      if (!result.success) {
        throw new Error(result.error || 'Server error occurred while fetching release notes.');
      }

      // Process and flatten entry items
      allItems = [];
      result.data.forEach(entry => {
        const parsed = parseReleaseEntry(entry);
        allItems.push(...parsed);
      });

      // Update last updated timestamp
      if (result.last_fetched) {
        const date = new Date(result.last_fetched * 1000);
        lastUpdatedTime.textContent = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + 
                                     ` (${date.toLocaleDateString()})`;
      }

      updateDashboardStats();
      applyFiltersAndSearch();
      
    } catch (error) {
      console.error('Failed to load releases:', error);
      errorMessage.textContent = error.message || 'An error occurred fetching release notes from Google Cloud RSS Feed.';
      setErrorState(true);
    } finally {
      setLoadingState(false);
    }
  }

  // --- Stats Dashboard Engine ---
  function updateDashboardStats() {
    let countTotal = allItems.length;
    let countFeatures = allItems.filter(item => item.type === 'Feature').length;
    let countAnnouncements = allItems.filter(item => item.type === 'Announcement').length;
    let countBreaking = allItems.filter(item => item.type === 'Breaking').length;
    let countIssues = allItems.filter(item => item.type === 'Issue').length;

    statTotal.textContent = countTotal;
    statFeatures.textContent = countFeatures;
    statAnnouncements.textContent = countAnnouncements;
    statBreaking.textContent = countBreaking;
    statIssues.textContent = countIssues;
  }

  // --- Search Highlighting Utility (Safe DOM Replacement) ---
  function highlightTextInElement(element, query) {
    if (!query || !element) return;
    const cleanQuery = query.trim().replace(/\s+/g, ' ');
    if (cleanQuery.length < 2) return;
    
    const terms = cleanQuery.split(' ').map(t => t.toLowerCase()).filter(t => t.length > 1);
    if (terms.length === 0) return;

    // Use TreeWalker to target Text nodes safely without corrupting element attributes/tags
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);
    const textNodes = [];
    let currentNode;

    while (currentNode = walker.nextNode()) {
      const textVal = currentNode.nodeValue;
      if (terms.some(term => textVal.toLowerCase().includes(term))) {
        textNodes.push(currentNode);
      }
    }

    textNodes.forEach(node => {
      const parent = node.parentNode;
      if (!parent || parent.tagName === 'SCRIPT' || parent.tagName === 'STYLE' || parent.tagName === 'MARK') {
        return;
      }
      
      const text = node.nodeValue;
      const escapedTerms = terms.map(t => t.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|');
      const regex = new RegExp(`(${escapedTerms})`, 'gi');
      
      const fragment = document.createDocumentFragment();
      let lastIndex = 0;
      
      text.replace(regex, (match, p1, index) => {
        // Append text prior to match
        if (index > lastIndex) {
          fragment.appendChild(document.createTextNode(text.substring(lastIndex, index)));
        }
        
        // Append highlighted <mark> node
        const mark = document.createElement('mark');
        mark.className = 'highlight';
        mark.textContent = match;
        fragment.appendChild(mark);
        
        lastIndex = index + match.length;
        return match;
      });

      // Append trailing text
      if (lastIndex < text.length) {
        fragment.appendChild(document.createTextNode(text.substring(lastIndex)));
      }

      parent.replaceChild(fragment, node);
    });
  }

  // --- Filtering & Search Dispatcher ---
  function applyFiltersAndSearch() {
    let results = [...allItems];

    // 1. Filter by category type
    if (activeFilter !== 'all') {
      results = results.filter(item => item.type === activeFilter);
    }

    // 2. Filter by search query
    if (searchQuery) {
      const queryTerms = searchQuery.toLowerCase().split(/\s+/).filter(t => t.length > 0);
      results = results.filter(item => {
        const itemContent = (item.contentHtml + ' ' + item.date + ' ' + item.type + ' ' + item.originalType).toLowerCase();
        return queryTerms.every(term => itemContent.includes(term));
      });
    }

    renderTimeline(results);
  }

  // --- Timeline Dynamic Rendering ---
  function renderTimeline(filteredItems) {
    timelineContainer.innerHTML = '';
    
    if (filteredItems.length === 0) {
      setEmptyState(true);
      return;
    }
    setEmptyState(false);

    // Group items by publication date (entry.date)
    const grouped = {};
    filteredItems.forEach(item => {
      if (!grouped[item.date]) {
        grouped[item.date] = {
          date: item.date,
          link: item.link,
          items: []
        };
      }
      grouped[item.date].items.push(item);
    });

    const docFragment = document.createDocumentFragment();

    // Loop through date groups
    Object.values(grouped).forEach(group => {
      const groupCard = document.createElement('article');
      groupCard.className = 'release-group-card';
      
      // Header for the date
      const groupHeader = document.createElement('div');
      groupHeader.className = 'release-day-header';
      
      const titleText = document.createElement('h2');
      // Calendar icon
      titleText.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
          <line x1="16" y1="2" x2="16" y2="6"></line>
          <line x1="8" y1="2" x2="8" y2="6"></line>
          <line x1="3" y1="10" x2="21" y2="10"></line>
        </svg>
        <span>${group.date}</span>
      `;
      groupHeader.appendChild(titleText);

      // Link to original release notes
      if (group.link) {
        const sourceLink = document.createElement('a');
        sourceLink.href = group.link;
        sourceLink.target = '_blank';
        sourceLink.rel = 'noopener noreferrer';
        sourceLink.className = 'release-source-link';
        sourceLink.innerHTML = `
          <span>Feed Link</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
            <polyline points="15 3 21 3 21 9"></polyline>
            <line x1="10" y1="14" x2="21" y2="3"></line>
          </svg>
        `;
        groupHeader.appendChild(sourceLink);
      }
      groupCard.appendChild(groupHeader);

      // Render release items for this date
      group.items.forEach(item => {
        const releaseDiv = document.createElement('div');
        releaseDiv.className = 'release-item';
        
        const badgeClass = item.type.toLowerCase();
        
        // Item content block structure
        releaseDiv.innerHTML = `
          <div class="release-item-header">
            <span class="badge ${badgeClass}">${item.originalType}</span>
          </div>
          <div class="release-content">${item.contentHtml}</div>
        `;

        // Highlight matching query
        if (searchQuery) {
          highlightTextInElement(releaseDiv.querySelector('.release-content'), searchQuery);
        }

        groupCard.appendChild(releaseDiv);
      });

      docFragment.appendChild(groupCard);
    });

    timelineContainer.appendChild(docFragment);
  }

  // --- UI State Managers ---
  function setLoadingState(isLoading) {
    if (isLoading) {
      loadingState.classList.remove('hidden');
      timelineContainer.classList.add('hidden');
      refreshBtn.disabled = true;
      refreshIcon.classList.add('loading-spin');
    } else {
      loadingState.classList.add('hidden');
      timelineContainer.classList.remove('hidden');
      refreshBtn.disabled = false;
      refreshIcon.classList.remove('loading-spin');
    }
  }

  function setErrorState(isError) {
    if (isError) {
      errorState.classList.remove('hidden');
      timelineContainer.classList.add('hidden');
      emptyState.classList.add('hidden');
    } else {
      errorState.classList.add('hidden');
    }
  }

  function setEmptyState(isEmpty) {
    if (isEmpty) {
      emptyState.classList.remove('hidden');
      timelineContainer.classList.add('hidden');
    } else {
      emptyState.classList.add('hidden');
    }
  }

  // --- Event Listeners & Interactions ---
  
  // Refresh Feed
  refreshBtn.addEventListener('click', () => fetchReleases(true));
  retryBtn.addEventListener('click', () => fetchReleases(true));

  // Theme Toggle Button
  themeToggleBtn.addEventListener('click', toggleTheme);

  // Search input handling
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    
    if (searchQuery.length > 0) {
      clearSearchBtn.style.display = 'flex';
    } else {
      clearSearchBtn.style.display = 'none';
    }
    
    applyFiltersAndSearch();
  });

  // Clear Search
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    applyFiltersAndSearch();
    searchInput.focus();
  });

  // Filter Pills clicking
  filterPills.forEach(pill => {
    pill.addEventListener('click', () => {
      filterPills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      
      activeFilter = pill.getAttribute('data-filter');
      applyFiltersAndSearch();
    });
  });

  // Stats Card Integration
  statsCards.forEach(card => {
    card.addEventListener('click', () => {
      const type = card.getAttribute('data-type');
      let targetFilter = 'all';
      
      if (type === 'Feature') targetFilter = 'Feature';
      else if (type === 'Announcement') targetFilter = 'Announcement';
      else if (type === 'Breaking') targetFilter = 'Breaking';
      else if (type === 'Issue') targetFilter = 'Issue';
      
      // Update pills highlights
      filterPills.forEach(p => {
        if (p.getAttribute('data-filter') === targetFilter) {
          p.classList.add('active');
        } else {
          p.classList.remove('active');
        }
      });

      activeFilter = targetFilter;
      applyFiltersAndSearch();
      
      // Scroll smoothly to the toolbar
      document.querySelector('.dashboard-toolbar').scrollIntoView({ behavior: 'smooth' });
    });
  });

  // Reset Filters trigger
  resetFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    
    filterPills.forEach(p => p.classList.remove('active'));
    filterPills[0].classList.add('active'); // 'All' pill
    activeFilter = 'all';
    
    applyFiltersAndSearch();
  });

  // --- Bootstrap Initialization ---
  initTheme();
  fetchReleases(false); // Check cache first
});
