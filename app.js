'use strict';

// Storage key for browser persistence
const STORAGE_KEY = 'personal_library_books';
const VIEW_KEY = 'personal_library_view';
const EXPORT_ALERT_KEY = 'personal_library_needs_export';

// App State
let books = [];
let currentView = localStorage.getItem(VIEW_KEY) || 'grid';
let searchQuery = '';
let strictTitleMatch = false;
let kindFilter = 'ALL';
let statusFilter = 'ALL';
let sortOption = 'added-desc';

// DOM Elements
const booksContainer = document.getElementById('books-container');
const searchInput = document.getElementById('search-input');
const searchClearBtn = document.getElementById('search-clear-btn');
const kindSelect = document.getElementById('kind-filter');
const statusSelect = document.getElementById('status-filter');
const sortSelect = document.getElementById('sort-filter');
const viewSeriesBtn = document.getElementById('view-series-btn');
const viewGridBtn = document.getElementById('view-grid-btn');
const viewTableBtn = document.getElementById('view-table-btn');
const addBookBtn = document.getElementById('add-book-btn');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file-input');

// Modal Elements
const bookModal = document.getElementById('book-modal');
const modalTitle = document.getElementById('modal-title');
const modalCloseBtn = document.getElementById('modal-close-btn');
const modalCancelBtn = document.getElementById('modal-cancel-btn');
const bookForm = document.getElementById('book-form');
const bookIdInput = document.getElementById('book-id');
const bookKindInput = document.getElementById('book-kind');
const bookStatusInput = document.getElementById('book-status');
const bookTitleInput = document.getElementById('book-title');
const bookVolumeInput = document.getElementById('book-volume');
const bookEditorInput = document.getElementById('book-editor');
const bookAuthorInput = document.getElementById('book-author');
const bookIsbnInput = document.getElementById('book-isbn');
const bookPublishedInput = document.getElementById('book-published');
const bookNotesInput = document.getElementById('book-notes');
const titleError = document.getElementById('title-error');

// Stats Elements
const statTotal = document.getElementById('stat-total');
const statOwned = document.getElementById('stat-owned');
const statWishlist = document.getElementById('stat-wishlist');
const statLent = document.getElementById('stat-lent');
const statBorrowed = document.getElementById('stat-borrowed');
const statManga = document.getElementById('stat-manga');
const statBd = document.getElementById('stat-bd');
const statComic = document.getElementById('stat-comic');

// Toast
const toast = document.getElementById('toast');
let toastTimer = null;

/**
 * Initialize application
 */
function init() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      books = JSON.parse(saved);
    } catch (e) {
      console.error('Failed to parse saved books from localStorage', e);
      books = [];
    }
  } else {
    // First run: start with a clean empty library
    books = [];
    saveBooks();
  }

  // Set initial view
  updateViewToggle(currentView);

  // Setup custom styled selects with rounded menus & violet hover
  setupCustomSelects();

  // Attach Event Listeners
  bindEvents();

  // Check if unexported changes exist
  if (localStorage.getItem(EXPORT_ALERT_KEY) === 'true') {
    setExportAlert(true);
  }

  // Render initial interface
  render();
}

/**
 * Bind all DOM event listeners
 */
function bindEvents() {
  // Search and filters
  searchInput.addEventListener('input', (e) => {
    strictTitleMatch = false;
    searchQuery = e.target.value.trim().toLowerCase();
    searchClearBtn.classList.toggle('visible', e.target.value.length > 0);
    render();
  });

  // Clear search on cross click
  searchClearBtn.addEventListener('click', () => {
    strictTitleMatch = false;
    searchInput.value = '';
    searchQuery = '';
    searchClearBtn.classList.remove('visible');
    searchInput.focus();
    render();
  });

  // Clear title validation error on input
  bookTitleInput.addEventListener('input', clearTitleError);

  kindSelect.addEventListener('change', (e) => {
    kindFilter = e.target.value;
    render();
  });

  statusSelect.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    render();
  });

  sortSelect.addEventListener('change', (e) => {
    sortOption = e.target.value;
    render();
  });

  // View toggle
  viewSeriesBtn.addEventListener('click', () => setView('series'));
  viewGridBtn.addEventListener('click', () => setView('grid'));
  viewTableBtn.addEventListener('click', () => setView('table'));

  // Modal actions
  addBookBtn.addEventListener('click', () => openModal());
  modalCloseBtn.addEventListener('click', closeModal);
  modalCancelBtn.addEventListener('click', closeModal);
  bookModal.addEventListener('click', (e) => {
    if (e.target === bookModal) closeModal();
  });

  // Save Book (Add or Edit)
  bookForm.addEventListener('submit', handleFormSubmit);

  // Import / Export
  exportBtn.addEventListener('click', exportBooksToJson);
  importBtn.addEventListener('click', () => importFileInput.click());
  importFileInput.addEventListener('change', handleImportFile);

  // Event delegation on books container (avoids window global pollution)
  booksContainer.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;

    const { action, id, kind, title } = actionBtn.dataset;
    if (action === 'open-series') {
      openSeriesInCards(kind, title);
    } else if (action === 'toggle-status') {
      toggleStatus(id);
    } else if (action === 'edit') {
      editBook(id);
    } else if (action === 'delete') {
      deleteBook(id);
    } else if (action === 'add') {
      openModal();
    }
  });

  // Stats bar tile click to filter
  const statsBar = document.getElementById('stats-bar');
  if (statsBar) {
    statsBar.addEventListener('click', (e) => {
      const card = e.target.closest('.stat-card');
      if (!card) return;

      const statType = card.dataset.stat;
      const filterVal = card.dataset.filter;

      if (statType === 'total') {
        // Complete single-pass reset: clear search query, strict series lock, all filters, and reset sort order
        searchInput.value = '';
        searchQuery = '';
        strictTitleMatch = false;
        searchClearBtn.classList.remove('visible');

        kindFilter = 'ALL';
        statusFilter = 'ALL';
        sortOption = 'added-desc';
        kindSelect.value = 'ALL';
        statusSelect.value = 'ALL';
        sortSelect.value = 'added-desc';

        syncSelectUI(kindSelect);
        syncSelectUI(statusSelect);
        syncSelectUI(sortSelect);

        render();
      } else if (statType === 'status') {
        if (strictTitleMatch) {
          searchInput.value = '';
          searchQuery = '';
          strictTitleMatch = false;
          searchClearBtn.classList.remove('visible');
        }
        statusFilter = (statusFilter === filterVal) ? 'ALL' : filterVal;
        statusSelect.value = statusFilter;
        syncSelectUI(statusSelect);
        render();
      } else if (statType === 'kind') {
        if (strictTitleMatch) {
          searchInput.value = '';
          searchQuery = '';
          strictTitleMatch = false;
          searchClearBtn.classList.remove('visible');
        }
        kindFilter = (kindFilter === filterVal) ? 'ALL' : filterVal;
        kindSelect.value = kindFilter;
        syncSelectUI(kindSelect);
        render();
      }
    });
  }

  // Close custom dropdowns on click outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.custom-select-wrapper')) {
      closeAllCustomSelects();
    }
  });

  // Keyboard shortcut: Escape to close open dropdown first, or modal if no dropdown was open
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openMenu = document.querySelector('.custom-select-menu.open');
      if (openMenu) {
        closeAllCustomSelects();
      } else if (bookModal.classList.contains('active')) {
        closeModal();
      }
    }
  });
}

/**
 * Setup custom styled dropdowns (rounded popup menu with violet hover)
 */
function setupCustomSelects() {
  const selects = document.querySelectorAll('select');
  selects.forEach(select => {
    if (select.dataset.customized === 'true') return;
    select.dataset.customized = 'true';

    select.classList.add('custom-select-native');

    const isFullWidth = select.classList.contains('form-control');
    const wrapper = document.createElement('div');
    wrapper.className = `custom-select-wrapper ${isFullWidth ? 'full-width' : ''}`;

    select.parentNode.insertBefore(wrapper, select);
    wrapper.appendChild(select);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';

    const selectedOpt = select.options[select.selectedIndex] || select.options[0];
    const labelSpan = document.createElement('span');
    labelSpan.className = 'custom-select-label';
    labelSpan.textContent = selectedOpt ? selectedOpt.text : '';

    const arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrowSvg.setAttribute('class', 'custom-select-arrow');
    arrowSvg.setAttribute('width', '12');
    arrowSvg.setAttribute('height', '12');
    arrowSvg.setAttribute('viewBox', '0 0 24 24');
    arrowSvg.setAttribute('fill', 'none');
    arrowSvg.setAttribute('stroke', 'currentColor');
    arrowSvg.setAttribute('stroke-width', '2.5');
    arrowSvg.setAttribute('stroke-linecap', 'round');
    arrowSvg.setAttribute('stroke-linejoin', 'round');
    const polyline = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    polyline.setAttribute('points', '6 9 12 15 18 9');
    arrowSvg.appendChild(polyline);

    trigger.appendChild(labelSpan);
    trigger.appendChild(arrowSvg);

    const menu = document.createElement('div');
    menu.className = 'custom-select-menu';

    Array.from(select.options).forEach(opt => {
      const optDiv = document.createElement('div');
      optDiv.className = `custom-select-option ${opt.selected ? 'selected' : ''}`;
      optDiv.dataset.value = opt.value;
      optDiv.textContent = opt.text;

      optDiv.addEventListener('click', (e) => {
        e.stopPropagation();
        select.value = opt.value;
        menu.classList.remove('open');
        trigger.classList.remove('open');
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      menu.appendChild(optDiv);
    });

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = menu.classList.contains('open');
      closeAllCustomSelects();
      if (!isOpen) {
        menu.classList.add('open');
        trigger.classList.add('open');
      }
    });

    wrapper.appendChild(trigger);
    wrapper.appendChild(menu);

    // Synchronize trigger text and selected option when select value changes
    select.addEventListener('change', () => syncSelectUI(select));
  });
}

/**
 * Synchronize custom select trigger label and option checkmarks with native select value
 */
function syncSelectUI(selectEl) {
  if (!selectEl || !selectEl.options) return;
  const currentOpt = selectEl.options[selectEl.selectedIndex];
  if (!currentOpt) return;
  const wrapper = selectEl.closest('.custom-select-wrapper');
  if (!wrapper) return;
  const label = wrapper.querySelector('.custom-select-label');
  if (label) label.textContent = currentOpt.text;
  wrapper.querySelectorAll('.custom-select-option').forEach(o => {
    o.classList.toggle('selected', o.dataset.value === currentOpt.value);
  });
}

function closeAllCustomSelects() {
  document.querySelectorAll('.custom-select-menu.open').forEach(m => m.classList.remove('open'));
  document.querySelectorAll('.custom-select-trigger.open').forEach(t => t.classList.remove('open'));
}

/**
 * Persist books array to localStorage
 */
function saveBooks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(books));
  updateStats();
}

/**
 * Update Export JSON button appearance when changes need exporting
 */
function setExportAlert(needed) {
  if (needed) {
    exportBtn.classList.add('btn-export-alert');
    localStorage.setItem(EXPORT_ALERT_KEY, 'true');
  } else {
    exportBtn.classList.remove('btn-export-alert');
    localStorage.removeItem(EXPORT_ALERT_KEY);
  }
}

/**
 * Switch view mode (grid or table)
 */
function setView(view) {
  currentView = view;
  localStorage.setItem(VIEW_KEY, view);
  updateViewToggle(view);
  render();
}

function updateViewToggle(view) {
  viewSeriesBtn.classList.toggle('active', view === 'series');
  viewGridBtn.classList.toggle('active', view === 'grid');
  viewTableBtn.classList.toggle('active', view === 'table');
}

/**
 * Update summary counters in a single pass (optimized performance)
 */
function updateStats() {
  let owned = 0;
  let wishlist = 0;
  let lent = 0;
  let borrowed = 0;
  let manga = 0;
  let bd = 0;
  let comic = 0;

  for (const b of books) {
    // Lent is a sub-status of Owned: you legally own the book
    if (b.status === 'Owned' || b.status === 'Lent') {
      owned++;
    }

    if (b.status === 'Wishlist') {
      wishlist++;
    } else if (b.status === 'Lent') {
      lent++;
    } else if (b.status === 'Borrowed') {
      borrowed++;
    }

    if (b.kind === 'Manga') manga++;
    else if (b.kind === 'BD') bd++;
    else if (b.kind === 'Comic') comic++;
  }

  statTotal.textContent = books.length;
  statOwned.textContent = owned;
  statWishlist.textContent = wishlist;
  if (statLent) statLent.textContent = lent;
  if (statBorrowed) statBorrowed.textContent = borrowed;
  statManga.textContent = manga;
  statBd.textContent = bd;
  statComic.textContent = comic;

  updateStatsActiveStates();
}

/**
 * Synchronize active visual state on stat cards based on active filters
 */
function updateStatsActiveStates() {
  const cards = document.querySelectorAll('.stat-card');
  cards.forEach(card => {
    const statType = card.dataset.stat;
    const filterVal = card.dataset.filter;

    if (statType === 'total') {
      card.classList.toggle('active', kindFilter === 'ALL' && statusFilter === 'ALL');
    } else if (statType === 'status') {
      card.classList.toggle('active', statusFilter === filterVal);
    } else if (statType === 'kind') {
      card.classList.toggle('active', kindFilter === filterVal);
    }
  });
}

/**
 * Filter and sort books based on current controls
 */
function getProcessedBooks() {
  let result = books.filter(book => {
    // Kind filter
    if (kindFilter !== 'ALL' && book.kind !== kindFilter) return false;

    // Status filter
    if (statusFilter !== 'ALL' && book.status !== statusFilter) return false;

    // Search query
    if (searchQuery) {
      if (strictTitleMatch) {
        if ((book.title || '').trim().toLowerCase() !== searchQuery) {
          return false;
        }
      } else {
        const matchTitle = (book.title || '').toLowerCase().includes(searchQuery);
        const matchAuthor = (book.author || '').toLowerCase().includes(searchQuery);
        const matchEditor = (book.editor || '').toLowerCase().includes(searchQuery);
        const matchVolume = (book.volume || '').toLowerCase().includes(searchQuery);

        // Clean comparison for ISBN (matches with or without hyphens)
        const cleanSearch = searchQuery.replace(/[-\s]/g, '');
        const cleanBookIsbn = (book.isbn || '').replace(/[-\s]/g, '').toLowerCase();
        const matchIsbn = (book.isbn || '').toLowerCase().includes(searchQuery) ||
                          (cleanSearch.length > 2 && cleanBookIsbn.includes(cleanSearch));

        const matchPublished = (book.published || '').toLowerCase().includes(searchQuery);
        const matchNotes = (book.notes || '').toLowerCase().includes(searchQuery);
        if (!matchTitle && !matchAuthor && !matchEditor && !matchVolume && !matchIsbn && !matchPublished && !matchNotes) {
          return false;
        }
      }
    }

    return true;
  });

  // Sorting
  result.sort((a, b) => {
    switch (sortOption) {
      case 'title-asc':
        return (a.title || '').localeCompare(b.title || '');
      case 'title-desc':
        return (b.title || '').localeCompare(a.title || '');
      case 'volume-asc':
        return (a.volume || '').localeCompare(b.volume || '', undefined, { numeric: true });
      case 'volume-desc':
        return (b.volume || '').localeCompare(a.volume || '', undefined, { numeric: true });
      case 'added-asc':
        return new Date(a.addedAt || 0) - new Date(b.addedAt || 0);
      case 'added-desc':
      default:
        return new Date(b.addedAt || 0) - new Date(a.addedAt || 0);
    }
  });

  return result;
}

/**
 * Render the main book listing
 */
function render() {
  updateStats();
  const processed = getProcessedBooks();

  if (processed.length === 0) {
    const isLibraryEmpty = books.length === 0;
    booksContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📖</div>
        <h3>${isLibraryEmpty ? 'Your library is empty' : 'No books found'}</h3>
        <p>${isLibraryEmpty ? 'Start organizing your Manga, BDs and Comics by adding your first book.' : 'No books match your current search or filter criteria.'}</p>
        <button class="btn btn-primary" data-action="add">+ Add Book</button>
      </div>
    `;
    return;
  }

  if (currentView === 'series') {
    renderSeriesView(processed);
  } else if (currentView === 'grid') {
    renderGridView(processed);
  } else {
    renderTableView(processed);
  }
}

/**
 * Helper to get badge visual info for each book status
 */
function getStatusBadgeInfo(status) {
  switch (status) {
    case 'Wishlist':
      return { className: 'badge-wishlist', icon: '★ Wishlist' };
    case 'Lent':
      return { className: 'badge-lent', icon: '↗ Lent' };
    case 'Borrowed':
      return { className: 'badge-borrowed', icon: '↙ Borrowed' };
    case 'Owned':
    default:
      return { className: 'badge-owned', icon: '✓ Owned' };
  }
}

/**
 * Helper to get contextual action button label for cards
 */
function getQuickActionInfo(status) {
  switch (status) {
    case 'Owned':
      return { label: 'Mark as Lent', title: 'Mark book as lent out to someone' };
    case 'Lent':
      return { label: 'Mark as Returned', title: 'Mark lent book as returned home' };
    case 'Borrowed':
      return { label: 'Return to Owner', title: 'Mark borrowed book as returned to owner' };
    case 'Wishlist':
    default:
      return { label: 'Mark as Owned', title: 'Mark book as purchased/owned' };
  }
}

/**
 * Format volume number for the series matrix pastilles:
 * Integer -> number (e.g. "1", "23")
 * Any non-integer -> "HS"
 */
function getVolumePillLabel(volumeStr) {
  if (!volumeStr || typeof volumeStr !== 'string') return 'HS';
  const trimmed = volumeStr.trim();
  if (/^\d+$/.test(trimmed)) {
    return trimmed;
  }
  return 'HS';
}

/**
 * Group books into series (mandatory count > 1 for same kind + title)
 */
function getGroupedSeries(items) {
  const map = new Map();

  for (const book of items) {
    const title = (book.title || '').trim();
    if (!title) continue;
    const kind = book.kind || 'Other';
    const key = `${kind}____${title.toLowerCase()}`;

    if (!map.has(key)) {
      map.set(key, {
        title: title,
        kind: kind,
        author: book.author || '',
        editor: book.editor || '',
        books: []
      });
    }

    const series = map.get(key);
    series.books.push(book);
    if (!series.author && book.author) series.author = book.author;
    if (!series.editor && book.editor) series.editor = book.editor;
  }

  // Strictly filter series with count > 1
  const seriesList = Array.from(map.values()).filter(s => s.books.length > 1);

  // Sort volumes within each series: numeric first (ascending), then non-integer HS
  for (const series of seriesList) {
    series.latestAdded = Math.max(...series.books.map(b => new Date(b.addedAt || 0).getTime()));
    series.earliestAdded = Math.min(...series.books.map(b => new Date(b.addedAt || 0).getTime()));

    series.books.sort((a, b) => {
      const trimmedA = (a.volume || '').trim();
      const trimmedB = (b.volume || '').trim();
      const isIntA = /^\d+$/.test(trimmedA);
      const isIntB = /^\d+$/.test(trimmedB);

      if (isIntA && !isIntB) return -1;
      if (!isIntA && isIntB) return 1;

      if (isIntA && isIntB) {
        return parseInt(trimmedA, 10) - parseInt(trimmedB, 10);
      }

      return trimmedA.localeCompare(trimmedB);
    });
  }

  // Sort series list according to active sort option (including chronological orders)
  seriesList.sort((a, b) => {
    switch (sortOption) {
      case 'title-desc':
        return b.title.localeCompare(a.title);
      case 'added-asc':
        return a.earliestAdded - b.earliestAdded;
      case 'added-desc':
        return b.latestAdded - a.latestAdded;
      case 'title-asc':
      default:
        return a.title.localeCompare(b.title);
    }
  });

  return seriesList;
}

/**
 * Render series view (Matrix of colored volume pastilles)
 */
function renderSeriesView(items) {
  const seriesList = getGroupedSeries(items);

  if (seriesList.length === 0) {
    booksContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📚</div>
        <h3>No series with multiple volumes found</h3>
        <p>The Series view groups titles that have 2 or more volumes. Single volumes are visible in the Cards and Table views.</p>
        <button class="btn btn-primary" data-action="add">+ Add Book</button>
      </div>
    `;
    return;
  }

  const cardsHtml = seriesList.map(series => {
    const kindClass = `badge-${series.kind.toLowerCase()}`;
    const authorText = series.author || '—';
    const editorText = series.editor ? ` • ${series.editor}` : '';

    const pillsHtml = series.books.map(b => {
      const label = getVolumePillLabel(b.volume);
      const statusInfo = getStatusBadgeInfo(b.status);
      return `<span class="series-pill ${statusInfo.className}">${escapeHtml(label)}</span>`;
    }).join('');

    return `
      <div class="series-card" data-action="open-series" data-kind="${escapeHtml(series.kind)}" data-title="${escapeHtml(series.title)}" title="Click to view all volumes of ${escapeHtml(series.title)} in Cards view">
        <div class="series-card-header">
          <span class="badge ${kindClass}">${escapeHtml(series.kind)}</span>
          <span class="series-count-badge">${series.books.length} volumes</span>
        </div>

        <h3 class="series-card-title">${escapeHtml(series.title)}</h3>
        <div class="series-card-meta">${escapeHtml(authorText)}${escapeHtml(editorText)}</div>

        <div class="series-matrix-wrapper">
          <div class="series-matrix">
            ${pillsHtml}
          </div>
        </div>

        <div class="series-card-hint">
          <span>Click to view in Cards view</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
        </div>
      </div>
    `;
  }).join('');

  booksContainer.innerHTML = `<div class="series-grid">${cardsHtml}</div>`;
}

/**
 * Switch from Series view to Cards view with pre-filled filters and strict title matching
 */
function openSeriesInCards(kind, title) {
  strictTitleMatch = true;
  currentView = 'grid';
  localStorage.setItem(VIEW_KEY, 'grid');
  updateViewToggle('grid');

  // Pre-fill search with exact title
  searchInput.value = title;
  searchQuery = title.toLowerCase();
  searchClearBtn.classList.add('visible');

  // Set kind filter, sync dropdown UI, and render once
  kindFilter = kind;
  kindSelect.value = kind;
  syncSelectUI(kindSelect);

  render();
}

/**
 * Render card grid view
 */
function renderGridView(items) {
  const cardsHtml = items.map(book => {
    const kindClass = `badge-${(book.kind || 'other').toLowerCase()}`;
    const statusInfo = getStatusBadgeInfo(book.status);
    const actionInfo = getQuickActionInfo(book.status);
    const volumeVal = (book.volume && book.volume.trim()) ? escapeHtml(book.volume.trim()) : 'HS';
    const volumeTag = `<span class="book-card-volume">VOLUME ${volumeVal}</span>`;
    const notesBlock = book.notes ? `<div class="book-card-notes">${escapeHtml(book.notes)}</div>` : '';
    const authorText = book.author || '—';
    const editorText = book.editor ? ` • ${book.editor}` : '';

    return `
      <div class="book-card" data-id="${escapeHtml(book.id)}">
        <div class="book-card-header">
          <div class="book-card-badges">
            <span class="badge ${kindClass}">${escapeHtml(book.kind)}</span>
            <span class="badge ${statusInfo.className}">${statusInfo.icon}</span>
          </div>
          ${volumeTag}
        </div>

        <h3 class="book-card-title">${escapeHtml(book.title)}</h3>
        <div class="book-card-meta">${escapeHtml(authorText)}${escapeHtml(editorText)}</div>

        <div class="book-card-details">
          <div class="detail-line">
            <span>ISBN</span>
            <strong>${escapeHtml(formatIsbn(book.isbn))}</strong>
          </div>
          <div class="detail-line">
            <span>Published</span>
            <strong>${escapeHtml(formatPublishedDate(book.published))}</strong>
          </div>
        </div>

        ${notesBlock}

        <div class="book-card-actions">
          <button class="btn btn-outline btn-sm" data-action="toggle-status" data-id="${escapeHtml(book.id)}" title="${actionInfo.title}">
            ${actionInfo.label}
          </button>
          <div style="display: flex; gap: 6px;">
            <button class="btn btn-outline btn-sm" data-action="edit" data-id="${escapeHtml(book.id)}" title="Edit book details">
              Edit
            </button>
            <button class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(book.id)}" title="Delete book">
              Delete
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  booksContainer.innerHTML = `<div class="book-grid">${cardsHtml}</div>`;
}

/**
 * Render table view
 */
function renderTableView(items) {
  const rowsHtml = items.map(book => {
    const kindClass = `badge-${(book.kind || 'other').toLowerCase()}`;
    const statusInfo = getStatusBadgeInfo(book.status);
    const actionInfo = getQuickActionInfo(book.status);
    const volumeVal = (book.volume && book.volume.trim()) ? book.volume.trim() : 'HS';

    return `
      <tr data-id="${escapeHtml(book.id)}">
        <td><span class="badge ${kindClass}">${escapeHtml(book.kind)}</span></td>
        <td><strong>${escapeHtml(book.title)}</strong></td>
        <td>${escapeHtml(volumeVal)}</td>
        <td>${escapeHtml(book.author || '—')}</td>
        <td>${escapeHtml(book.editor || '—')}</td>
        <td>
          <button class="badge ${statusInfo.className}" style="cursor: pointer; border: none;" data-action="toggle-status" data-id="${escapeHtml(book.id)}" title="${actionInfo.title}">
            ${statusInfo.icon}
          </button>
        </td>
        <td>
          <div style="display: flex; gap: 6px;">
            <button class="btn btn-outline btn-sm" data-action="edit" data-id="${escapeHtml(book.id)}">Edit</button>
            <button class="btn btn-danger btn-sm" data-action="delete" data-id="${escapeHtml(book.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  booksContainer.innerHTML = `
    <div class="table-wrapper">
      <table class="book-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Title</th>
            <th>Volume</th>
            <th>Author</th>
            <th>Editor</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;
}

/**
 * Open Modal for Add or Edit
 */
function openModal(bookToEdit = null) {
  bookForm.reset();

  if (bookToEdit) {
    modalTitle.textContent = 'Edit Book';
    bookIdInput.value = bookToEdit.id;
    bookKindInput.value = bookToEdit.kind || 'Manga';
    bookStatusInput.value = bookToEdit.status || 'Owned';
    bookTitleInput.value = bookToEdit.title || '';
    bookVolumeInput.value = bookToEdit.volume || '';
    bookEditorInput.value = bookToEdit.editor || '';
    bookAuthorInput.value = bookToEdit.author || '';
    bookIsbnInput.value = normalizeIsbn(bookToEdit.isbn);
    bookPublishedInput.value = bookToEdit.published || '';
    bookNotesInput.value = bookToEdit.notes || '';
  } else {
    modalTitle.textContent = 'Add a Book';
    bookIdInput.value = '';
    bookKindInput.value = 'Manga';
    bookStatusInput.value = 'Owned';
    bookIsbnInput.value = '';
    bookPublishedInput.value = '';
  }

  clearTitleError();
  bookModal.classList.add('active');
  bookKindInput.dispatchEvent(new Event('change'));
  bookStatusInput.dispatchEvent(new Event('change'));
  bookTitleInput.focus();
}

/**
 * Close Modal
 */
function closeModal() {
  clearTitleError();
  closeAllCustomSelects();
  bookModal.classList.remove('active');
}

/**
 * Custom validation error handling for title input
 */
function showTitleError(msg) {
  bookTitleInput.classList.remove('input-error');
  // Trigger reflow to restart shake animation
  void bookTitleInput.offsetWidth;
  bookTitleInput.classList.add('input-error');
  titleError.textContent = msg;
  titleError.classList.add('visible');
  bookTitleInput.focus();
}

function clearTitleError() {
  bookTitleInput.classList.remove('input-error');
  titleError.textContent = '';
  titleError.classList.remove('visible');
}

/**
 * Generate a unique book identifier
 */
function generateBookId(index = 0) {
  return `book-${Date.now()}-${Math.random().toString(36).substr(2, 4)}-${index}`;
}

/**
 * Parse volume string to support batch creation:
 * - Semicolon list: "1;3" -> ["1", "3"]
 * - Numeric range: "1-3" -> ["1", "2", "3"]
 * - Combined: "1-3; 5; 7-9" -> ["1", "2", "3", "5", "7", "8", "9"]
 * - Single value: "23" -> ["23"]
 */
function parseVolumes(rawVolume) {
  if (!rawVolume || typeof rawVolume !== 'string') {
    return [''];
  }

  const raw = rawVolume.trim();
  if (!raw) return [''];

  const parts = raw.split(';').map(p => p.trim()).filter(p => p.length > 0);
  const result = [];

  for (const part of parts) {
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (start <= end) {
        const count = Math.min(end - start + 1, 500);
        for (let i = 0; i < count; i++) {
          result.push(String(start + i));
        }
      } else {
        const count = Math.min(start - end + 1, 500);
        for (let i = 0; i < count; i++) {
          result.push(String(start - i));
        }
      }
    } else {
      result.push(part);
    }
  }

  return result.length > 0 ? result : [''];
}

/**
 * Handle form submit (Add or Edit with batch volume support)
 */
function handleFormSubmit(e) {
  e.preventDefault();

  const id = bookIdInput.value;
  let publishedVal = bookPublishedInput.value.trim();
  if (publishedVal) {
    const dateMatch = publishedVal.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!dateMatch) {
      showToast('Date must be in dd/mm/yyyy format (e.g. 23/05/1993)');
      return;
    }

    const day = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const year = parseInt(dateMatch[3], 10);

    if (year < 1800 || year > 2100) {
      showToast('Year must be between 1800 and 2100');
      return;
    }

    if (month < 1 || month > 12) {
      showToast('Invalid month: must be between 01 and 12 (dd/mm/yyyy)');
      return;
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    if (day < 1 || day > daysInMonth) {
      showToast(`Invalid day: month ${String(month).padStart(2, '0')} has ${daysInMonth} days`);
      return;
    }

    publishedVal = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  }

  const bookData = {
    title: bookTitleInput.value.trim(),
    kind: bookKindInput.value,
    status: bookStatusInput.value,
    volume: bookVolumeInput.value.trim(),
    editor: bookEditorInput.value.trim(),
    author: bookAuthorInput.value.trim(),
    isbn: normalizeIsbn(bookIsbnInput.value),
    published: publishedVal,
    notes: bookNotesInput.value.trim()
  };

  if (!bookData.title) {
    showTitleError('Please fill out this field');
    return;
  }

  const volumes = parseVolumes(bookData.volume);

  if (id) {
    // Edit existing book
    const index = books.findIndex(b => b.id === id);
    if (index !== -1) {
      books[index] = {
        ...books[index],
        ...bookData,
        volume: volumes[0],
        updatedAt: new Date().toISOString()
      };

      if (volumes.length > 1) {
        const now = Date.now();
        for (let i = 1; i < volumes.length; i++) {
          books.splice(index + i, 0, {
            id: generateBookId(i),
            ...bookData,
            volume: volumes[i],
            addedAt: new Date(now - i).toISOString()
          });
        }
        showToast(`Updated "${bookData.title}" and created ${volumes.length - 1} extra volume(s)`);
      } else {
        showToast(`Updated "${bookData.title}"`);
      }
    }
  } else {
    // Add new book(s) in batch
    const now = Date.now();
    const newBooks = volumes.map((vol, idx) => ({
      id: generateBookId(idx),
      ...bookData,
      volume: vol,
      addedAt: new Date(now - idx).toISOString()
    }));

    books.unshift(...newBooks);

    if (newBooks.length > 1) {
      showToast(`Added ${newBooks.length} volumes for "${bookData.title}" (Volume ${volumes[0]} → ${volumes[volumes.length - 1]})`);
    } else {
      showToast(`Added "${bookData.title}" ${volumes[0] ? `(Volume ${volumes[0]})` : ''} to your library`);
    }
  }

  saveBooks();
  setExportAlert(true);
  closeModal();
  render();
}

/**
 * Edit book entry by ID
 */
function editBook(id) {
  const book = books.find(b => b.id === id);
  if (book) {
    openModal(book);
  }
}

/**
 * Delete a book with user confirmation
 */
function deleteBook(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  const desc = book.volume ? `"${book.title}" (Volume ${book.volume})` : `"${book.title}"`;
  const confirmed = window.confirm(`Are you sure you want to delete ${desc}?`);

  if (confirmed) {
    books = books.filter(b => b.id !== id);
    saveBooks();
    setExportAlert(true);
    render();
    showToast(`Deleted ${desc}`);
  }
}

/**
 * Contextual quick toggle for book status
 */
function toggleStatus(id) {
  const book = books.find(b => b.id === id);
  if (!book) return;

  switch (book.status) {
    case 'Wishlist':
      book.status = 'Owned';
      break;
    case 'Owned':
      book.status = 'Lent';
      break;
    case 'Lent':
      book.status = 'Owned';
      break;
    case 'Borrowed':
      book.status = 'Owned';
      break;
    default:
      book.status = 'Owned';
  }

  saveBooks();
  setExportAlert(true);
  render();
  showToast(`Updated status of "${book.title}" to ${book.status}`);
}

/**
 * Generate timestamp in yyyymmddhh24miss format
 */
function getExportTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const yyyy = now.getFullYear();
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh = pad(now.getHours());
  const mi = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `${yyyy}${mm}${dd}${hh}${mi}${ss}`;
}

/**
 * Export books collection to a downloadable JSON file (sparse JSON: omits empty fields)
 */
function exportBooksToJson() {
  // Omit empty fields to reduce export size and improve human readability
  const cleanBooks = books.map(book => {
    const cleanEntry = {};
    for (const [key, val] of Object.entries(book)) {
      if (val !== '' && val !== null && val !== undefined) {
        cleanEntry[key] = val;
      }
    }
    return cleanEntry;
  });

  const dataStr = JSON.stringify(cleanBooks, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const filename = `books.bkup.${getExportTimestamp()}.json`;
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', url);
  downloadAnchor.setAttribute('download', filename);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  URL.revokeObjectURL(url);

  setExportAlert(false);
  showToast(`Library exported as ${filename}`);
}

/**
 * Import books from a local JSON file
 */
function handleImportFile(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (!Array.isArray(imported)) {
        throw new Error('Invalid JSON format: expected an array of books.');
      }

      // Basic validation and strict type casting
      const validBooks = imported.map((item, idx) => ({
        id: item && item.id ? String(item.id) : generateBookId(idx),
        title: item && item.title ? String(item.title) : 'Untitled',
        kind: item && item.kind ? String(item.kind) : 'Other',
        status: item && item.status ? String(item.status) : 'Owned',
        volume: item && item.volume !== undefined && item.volume !== null ? String(item.volume) : '',
        editor: item && item.editor ? String(item.editor) : '',
        author: item && item.author ? String(item.author) : '',
        isbn: normalizeIsbn(item && item.isbn ? String(item.isbn) : ''),
        published: item && item.published ? String(item.published) : '',
        notes: item && item.notes ? String(item.notes) : '',
        addedAt: item && item.addedAt ? String(item.addedAt) : new Date().toISOString()
      }));

      const confirmed = window.confirm(
        `Importing this file will replace your current library with the ${validBooks.length} book(s) from the file.\n\n` +
        `Do you want to proceed?`
      );

      if (!confirmed) {
        return;
      }

      books = validBooks;
      saveBooks();
      setExportAlert(false);
      render();
      showToast(`Successfully loaded ${validBooks.length} book(s)!`);
    } catch (err) {
      alert('Error importing JSON file: ' + err.message);
    } finally {
      importFileInput.value = '';
    }
  };

  reader.readAsText(file);
}

/**
 * Display toast notification
 */
function showToast(message) {
  if (toastTimer) clearTimeout(toastTimer);
  toast.textContent = message;
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
  }, 2800);
}

/**
 * Normalize and format an ISBN string (e.g. 9782876952058 -> 978-2-87695-205-8)
 * Returns formatted string, or empty string if empty.
 */
function normalizeIsbn(isbnStr) {
  if (!isbnStr || typeof isbnStr !== 'string') return '';
  const raw = isbnStr.trim();
  if (!raw) return '';
  if (raw.includes('-')) return raw;

  const clean = raw.replace(/[^0-9X]/gi, '');

  if (clean.length === 13) {
    if (clean.startsWith('9782')) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 4)}-${clean.slice(4, 9)}-${clean.slice(9, 12)}-${clean.slice(12, 13)}`;
    }
    if (clean.startsWith('97910')) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 5)}-${clean.slice(5, 9)}-${clean.slice(9, 12)}-${clean.slice(12, 13)}`;
    }
    return `${clean.slice(0, 3)}-${clean.slice(3, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 13)}`;
  }

  if (clean.length === 10) {
    return `${clean.slice(0, 1)}-${clean.slice(1, 5)}-${clean.slice(5, 9)}-${clean.slice(9, 10)}`;
  }

  return raw;
}

/**
 * Format ISBN for display (returns '—' if empty)
 */
function formatIsbn(isbnStr) {
  const normalized = normalizeIsbn(isbnStr);
  return normalized || '—';
}

/**
 * Format publication date from dd/mm/yyyy to English readable style: "Sat, Dec 12, 2026"
 */
function formatPublishedDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '—';
  const match = dateStr.trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (!match) return dateStr;

  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10) - 1; // 0-indexed in JS Date
  const year = parseInt(match[3], 10);

  const d = new Date(year, month, day);
  if (isNaN(d.getTime())) return dateStr;

  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
}

/**
 * Helper to escape HTML characters
 */
function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Start application
window.addEventListener('DOMContentLoaded', init);
