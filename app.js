'use strict';

// Storage key for browser persistence
const STORAGE_KEY = 'personal_library_books';
const VIEW_KEY = 'personal_library_view';
const EXPORT_ALERT_KEY = 'personal_library_needs_export';

// Allowed enumerations for data validation
const ALLOWED_KINDS = ['Manga', 'BD', 'Comic', 'Other'];
const ALLOWED_STATUSES = ['Owned', 'Wishlist', 'Lent', 'Borrowed'];

// App State
let books = [];
let currentView = localStorage.getItem(VIEW_KEY) || 'grid';
let searchQuery = '';
let strictTitleMatch = false;
let kindFilter = 'ALL';
let statusFilter = 'ALL';
let sortOption = 'added-desc';
let selectedBookIds = new Set();
let lastCheckedCheckbox = null;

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

// Selection Bar Elements (Batch Actions)
const selectionBar = document.getElementById('selection-bar');
const selectionCount = document.getElementById('selection-count');
const selectionDeselectBtn = document.getElementById('selection-deselect-btn');
const selectionDeleteBtn = document.getElementById('selection-delete-btn');
const selectionDeleteLabel = document.getElementById('selection-delete-label');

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
const bookSubtitleInput = document.getElementById('book-subtitle');
const bookVolumeInput = document.getElementById('book-volume');
const bookEditorInput = document.getElementById('book-editor');
const bookAuthorInput = document.getElementById('book-author');
const bookIsbnInput = document.getElementById('book-isbn');
const bookPublishedInput = document.getElementById('book-published');
const bookNotesInput = document.getElementById('book-notes');
const editorAutocompleteMenu = document.getElementById('editor-autocomplete-menu');
const authorAutocompleteMenu = document.getElementById('author-autocomplete-menu');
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
const statOther = document.getElementById('stat-other');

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

  // Setup custom autocomplete for Editor and Author fields
  setupAutocompletes();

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

  // Auto-format ISBN on blur & clear error on input
  bookIsbnInput.addEventListener('blur', () => {
    bookIsbnInput.value = normalizeIsbn(bookIsbnInput.value);
  });
  bookIsbnInput.addEventListener('input', () => {
    bookIsbnInput.classList.remove('input-error');
  });

  // Clear date validation error on input
  bookPublishedInput.addEventListener('input', () => {
    bookPublishedInput.classList.remove('input-error');
  });

  // Clear volume validation error on input
  bookVolumeInput.addEventListener('input', () => {
    bookVolumeInput.classList.remove('input-error');
  });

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
  // Close modal when clicking outside (on the backdrop overlay)
  // Disabled to prevent accidental data loss. Uncomment to re-enable.
  // bookModal.addEventListener('click', (e) => {
  //   if (e.target === bookModal) closeModal();
  // });

  // Save Book (Add or Edit)
  bookForm.addEventListener('submit', handleFormSubmit);

  // Import / Export
  exportBtn.addEventListener('click', exportBooksToJson);
  importBtn.addEventListener('click', () => importFileInput.click());
  importFileInput.addEventListener('change', handleImportFile);

  // Unified event delegation on books container (avoids window global pollution)
  booksContainer.addEventListener('click', (e) => {
    // 1. Handle row checkbox clicks (with Shift + Click range selection support)
    const rowCheckbox = e.target.closest('.book-row-checkbox');
    if (rowCheckbox) {
      if (e.shiftKey && lastCheckedCheckbox && lastCheckedCheckbox !== rowCheckbox) {
        const checkboxes = Array.from(booksContainer.querySelectorAll('.book-row-checkbox'));
        const start = checkboxes.indexOf(lastCheckedCheckbox);
        const end = checkboxes.indexOf(rowCheckbox);
        if (start !== -1 && end !== -1) {
          const [low, high] = start < end ? [start, end] : [end, start];
          const targetState = rowCheckbox.checked;
          for (let i = low; i <= high; i++) {
            const itemCb = checkboxes[i];
            const id = itemCb.dataset.id;
            itemCb.checked = targetState;
            if (targetState) {
              selectedBookIds.add(id);
              itemCb.closest('tr')?.classList.add('selected-row');
            } else {
              selectedBookIds.delete(id);
              itemCb.closest('tr')?.classList.remove('selected-row');
            }
          }
          syncSelectAllCheckbox();
          updateSelectionBar();
        }
      }
      lastCheckedCheckbox = rowCheckbox;
      return;
    }

    // 2. Check if a specific action button was clicked
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const { action, id, kind, title } = actionBtn.dataset;
      if (action === 'open-series') {
        openSeriesInCards(kind, title);
        return;
      } else if (action === 'toggle-status') {
        toggleStatus(id);
        return;
      } else if (action === 'edit') {
        editBook(id);
        return;
      } else if (action === 'delete') {
        deleteBook(id);
        return;
      } else if (action === 'add') {
        openModal();
        return;
      }
    }

    // 3. Do not trigger edit if clicking on a checkbox or its container cell
    if (e.target.closest('[data-no-edit="true"]') || e.target.closest('.table-checkbox')) {
      return;
    }

    // 4. Do not trigger edit if the user was selecting/copying text
    const selection = window.getSelection();
    if (selection && selection.toString().trim().length > 0) return;

    // 5. Clicking anywhere on a book card (Cards view) or table row (Table view) opens the edit modal
    const clickableItem = e.target.closest('.book-card, .book-table tbody tr');
    if (clickableItem && clickableItem.dataset.id) {
      editBook(clickableItem.dataset.id);
    }
  });

  // Handle table checkbox changes (select all or individual rows)
  booksContainer.addEventListener('change', (e) => {
    if (e.target.id === 'select-all-checkbox') {
      const rowCbs = booksContainer.querySelectorAll('.book-row-checkbox');
      const checkAll = e.target.checked;
      rowCbs.forEach(cb => {
        const id = cb.dataset.id;
        cb.checked = checkAll;
        if (checkAll) {
          selectedBookIds.add(id);
          cb.closest('tr')?.classList.add('selected-row');
        } else {
          selectedBookIds.delete(id);
          cb.closest('tr')?.classList.remove('selected-row');
        }
      });
      updateSelectionBar();
      return;
    }

    if (e.target.classList.contains('book-row-checkbox')) {
      const id = e.target.dataset.id;
      if (e.target.checked) {
        selectedBookIds.add(id);
        e.target.closest('tr')?.classList.add('selected-row');
      } else {
        selectedBookIds.delete(id);
        e.target.closest('tr')?.classList.remove('selected-row');
      }
      syncSelectAllCheckbox();
      updateSelectionBar();
    }
  });

  // Floating Selection Bar actions (Batch Deselect / Batch Delete)
  if (selectionDeselectBtn) {
    selectionDeselectBtn.addEventListener('click', () => {
      selectedBookIds.clear();
      const checkboxes = booksContainer.querySelectorAll('.book-row-checkbox');
      checkboxes.forEach(cb => {
        cb.checked = false;
        cb.closest('tr')?.classList.remove('selected-row');
      });
      syncSelectAllCheckbox();
      updateSelectionBar();
    });
  }

  if (selectionDeleteBtn) {
    selectionDeleteBtn.addEventListener('click', () => {
      const count = selectedBookIds.size;
      if (count === 0) return;

      const confirmed = window.confirm(
        `Are you sure you want to permanently delete these ${count} selected book(s) from your library?\n\n` +
        `This action cannot be undone.`
      );

      if (!confirmed) return;

      const remainingBooks = books.filter(b => !selectedBookIds.has(b.id));
      const deletedCount = books.length - remainingBooks.length;
      books = remainingBooks;

      selectedBookIds.clear();
      updateSelectionBar();
      saveBooks();
      setExportAlert(true);
      render();
      showToast(`Successfully deleted ${deletedCount} book(s)`);
    });
  }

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

  // Close custom dropdowns and autocompletes on click outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.custom-select-wrapper')) {
      closeAllCustomSelects();
    }
    if (!e.target.closest('.autocomplete-container')) {
      closeAllAutocompletes();
    }
  });

  // Keyboard shortcuts: Escape handling and Modal Focus Trap
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const openSelectMenu = document.querySelector('.custom-select-menu.open');
      if (openSelectMenu) {
        closeAllCustomSelects();
        return;
      }
      const openAutocomplete = document.querySelector('.autocomplete-menu.open');
      if (openAutocomplete) {
        closeAllAutocompletes();
        return;
      }
      if (bookModal.classList.contains('active')) {
        closeModal();
      }
      return;
    }

    // Focus Trap: keep Tab and Shift+Tab cycling strictly inside the active modal dialog
    if (e.key === 'Tab' && bookModal.classList.contains('active')) {
      const focusableSelectors = [
        'button:not([disabled])',
        'input:not([disabled]):not([type="hidden"]):not([tabindex="-1"])',
        'textarea:not([disabled])',
        '[tabindex]:not([tabindex="-1"])'
      ].join(',');

      const focusableElements = Array.from(bookModal.querySelectorAll(focusableSelectors))
        .filter(el => el.offsetWidth > 0 || el.offsetHeight > 0 || el === document.activeElement);

      if (focusableElements.length === 0) return;

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];

      if (e.shiftKey) {
        // Shift + Tab on the first element wraps to the last element
        if (document.activeElement === firstElement || !bookModal.contains(document.activeElement)) {
          e.preventDefault();
          lastElement.focus();
        }
      } else {
        // Tab on the last element wraps to the first element
        if (document.activeElement === lastElement || !bookModal.contains(document.activeElement)) {
          e.preventDefault();
          firstElement.focus();
        }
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
    select.setAttribute('tabindex', '-1');
    select.setAttribute('aria-hidden', 'true');

    const isFullWidth = select.classList.contains('form-control');
    const wrapper = document.createElement('div');
    wrapper.className = `custom-select-wrapper ${isFullWidth ? 'full-width' : ''}`;

    select.parentNode.insertBefore(wrapper, select);
    wrapper.appendChild(select);

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'custom-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    // Prevent clicking on associated <label> from invoking the native browser select picker
    if (select.id) {
      const associatedLabel = document.querySelector(`label[for="${select.id}"]`);
      if (associatedLabel) {
        associatedLabel.addEventListener('click', (e) => {
          e.preventDefault();
          trigger.focus();
        });
      }
    }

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
    menu.setAttribute('role', 'listbox');

    let focusedIndex = select.selectedIndex >= 0 ? select.selectedIndex : 0;

    function openDropdown() {
      closeAllCustomSelects();
      menu.classList.add('open');
      trigger.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      focusedIndex = select.selectedIndex >= 0 ? select.selectedIndex : 0;
      updateFocusedOption();
    }

    function closeDropdown() {
      menu.classList.remove('open');
      trigger.classList.remove('open');
      trigger.setAttribute('aria-expanded', 'false');
      clearOptionFocus();
    }

    function selectOption(index) {
      if (index >= 0 && index < select.options.length) {
        select.selectedIndex = index;
        syncSelectUI(select);
        select.dispatchEvent(new Event('change', { bubbles: true }));
        closeDropdown();
        trigger.focus();
      }
    }

    function updateFocusedOption() {
      const optionDivs = menu.querySelectorAll('.custom-select-option');
      optionDivs.forEach((optDiv, idx) => {
        if (idx === focusedIndex) {
          optDiv.classList.add('focused');
          optDiv.scrollIntoView({ block: 'nearest' });
        } else {
          optDiv.classList.remove('focused');
        }
      });
    }

    function clearOptionFocus() {
      menu.querySelectorAll('.custom-select-option').forEach(o => o.classList.remove('focused'));
    }

    Array.from(select.options).forEach((opt, optIdx) => {
      const optDiv = document.createElement('div');
      optDiv.className = `custom-select-option ${opt.selected ? 'selected' : ''}`;
      optDiv.dataset.value = opt.value;
      optDiv.textContent = opt.text;
      optDiv.setAttribute('role', 'option');

      optDiv.addEventListener('mousemove', () => {
        if (focusedIndex !== optIdx) {
          focusedIndex = optIdx;
          updateFocusedOption();
        }
      });

      optDiv.addEventListener('click', (e) => {
        e.stopPropagation();
        selectOption(optIdx);
      });

      menu.appendChild(optDiv);
    });

    trigger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = menu.classList.contains('open');
      if (isOpen) {
        closeDropdown();
      } else {
        openDropdown();
      }
    });

    // Keyboard navigation (ArrowDown, ArrowUp, Enter, Space, Escape, Tab, and letter type-ahead)
    trigger.addEventListener('keydown', (e) => {
      const isOpen = menu.classList.contains('open');

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else {
          focusedIndex = (focusedIndex + 1) % select.options.length;
          updateFocusedOption();
        }
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!isOpen) {
          openDropdown();
        } else {
          focusedIndex = (focusedIndex - 1 + select.options.length) % select.options.length;
          updateFocusedOption();
        }
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (isOpen) {
          selectOption(focusedIndex);
        } else {
          openDropdown();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (isOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeDropdown();
        }
        return;
      }

      if (e.key === 'Tab') {
        if (isOpen) {
          selectOption(focusedIndex);
        }
        return;
      }

      // Quick type-ahead jump (e.g. typing 'm' selects 'Manga', 'w' selects 'Wishlist')
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        const char = e.key.toLowerCase();
        const matchIdx = Array.from(select.options).findIndex(opt =>
          opt.text.trim().toLowerCase().startsWith(char)
        );
        if (matchIdx !== -1) {
          e.preventDefault();
          focusedIndex = matchIdx;
          if (isOpen) {
            updateFocusedOption();
          } else {
            selectOption(matchIdx);
          }
        }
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
  document.querySelectorAll('.custom-select-trigger.open').forEach(t => {
    t.classList.remove('open');
    t.setAttribute('aria-expanded', 'false');
  });
  document.querySelectorAll('.custom-select-option.focused').forEach(o => o.classList.remove('focused'));
}

/**
 * Remove accents for tolerant search and autocomplete matching
 */
function removeAccents(str) {
  if (!str) return '';
  return str.normalize('NFD').replace(new RegExp('[\\u0300-\\u036f]', 'g'), '');
}

/**
 * Highlight matching portion in suggestion text safely
 */
function highlightMatch(text, query) {
  if (!query) return escapeHtml(text);
  const normText = removeAccents(text).toLowerCase();
  const normQuery = removeAccents(query).toLowerCase();
  const idx = normText.indexOf(normQuery);
  if (idx === -1) return escapeHtml(text);

  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + query.length);
  const after = text.slice(idx + query.length);

  return `${escapeHtml(before)}<span class="autocomplete-match">${escapeHtml(match)}</span>${escapeHtml(after)}`;
}

/**
 * Extract distinct editors from current library, sorted by usage frequency
 */
function getUniqueEditors() {
  const map = new Map();
  books.forEach(b => {
    const val = (b.editor || '').trim();
    if (val) {
      map.set(val, (map.get(val) || 0) + 1);
    }
  });
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * Extract distinct authors from current library, sorted by usage frequency
 */
function getUniqueAuthors() {
  const map = new Map();
  books.forEach(b => {
    const val = (b.author || '').trim();
    if (!val) return;
    map.set(val, (map.get(val) || 0) + 1);

    // Also index individual authors if multiple were entered with comma, slash, or ampersand
    const parts = val.split(/[,&/]/).map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      parts.forEach(p => {
        map.set(p, (map.get(p) || 0) + 1);
      });
    }
  });
  return Array.from(map.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function closeAllAutocompletes() {
  document.querySelectorAll('.autocomplete-menu.open').forEach(m => {
    m.classList.remove('open');
    m.innerHTML = '';
  });
}

/**
 * Setup custom-styled autocomplete on an input element
 */
function setupAutocomplete(inputEl, menuEl, getSourceDataFn) {
  if (!inputEl || !menuEl) return;
  let activeIndex = -1;
  let currentMatches = [];
  let isSelecting = false;

  function closeMenu() {
    menuEl.classList.remove('open');
    menuEl.innerHTML = '';
    activeIndex = -1;
    currentMatches = [];
  }

  function renderMatches(matches, query) {
    currentMatches = matches;
    activeIndex = -1;
    if (matches.length === 0) {
      closeMenu();
      return;
    }

    menuEl.innerHTML = matches.map((item, idx) => `
      <div class="autocomplete-item" data-index="${idx}">
        <span class="autocomplete-item-text">${highlightMatch(item.name, query)}</span>
        <span class="autocomplete-item-count">${item.count}</span>
      </div>
    `).join('');

    menuEl.classList.add('open');
  }

  function updateActiveItem() {
    const items = menuEl.querySelectorAll('.autocomplete-item');
    items.forEach((item, idx) => {
      if (idx === activeIndex) {
        item.classList.add('active');
        item.scrollIntoView({ block: 'nearest' });
      } else {
        item.classList.remove('active');
      }
    });
  }

  function selectMatch(item) {
    if (!item) return;
    isSelecting = true;
    inputEl.value = item.name;
    closeMenu();
    setTimeout(() => {
      isSelecting = false;
    }, 100);
  }

  // Filter as user types (case-insensitive & accent-tolerant)
  inputEl.addEventListener('input', () => {
    if (isSelecting) return;
    const query = inputEl.value.trim();
    if (!query) {
      closeMenu();
      return;
    }

    const normQuery = removeAccents(query).toLowerCase();
    const sourceData = getSourceDataFn();
    const matches = sourceData.filter(item => {
      const normName = removeAccents(item.name).toLowerCase();
      return normName.includes(normQuery);
    }).slice(0, 8); // Top 8 suggestions

    renderMatches(matches, query);
  });

  // Focus: show suggestions if input already contains text
  inputEl.addEventListener('focus', () => {
    if (isSelecting) return;
    const query = inputEl.value.trim();
    if (query) {
      const normQuery = removeAccents(query).toLowerCase();
      const sourceData = getSourceDataFn();
      const matches = sourceData.filter(item => {
        const normName = removeAccents(item.name).toLowerCase();
        return normName.includes(normQuery);
      }).slice(0, 8);
      renderMatches(matches, query);
    }
  });

  // Keyboard navigation (ArrowDown, ArrowUp, Enter, Tab, Escape)
  inputEl.addEventListener('keydown', (e) => {
    if (!menuEl.classList.contains('open')) {
      if (e.key === 'ArrowDown') {
        const query = inputEl.value.trim();
        const normQuery = removeAccents(query).toLowerCase();
        const sourceData = getSourceDataFn();
        const matches = (query ? sourceData.filter(item => removeAccents(item.name).toLowerCase().includes(normQuery)) : sourceData).slice(0, 8);
        if (matches.length > 0) {
          e.preventDefault();
          renderMatches(matches, query);
          activeIndex = 0;
          updateActiveItem();
        }
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % currentMatches.length;
      updateActiveItem();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + currentMatches.length) % currentMatches.length;
      updateActiveItem();
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      if (activeIndex >= 0 && activeIndex < currentMatches.length) {
        e.preventDefault();
        selectMatch(currentMatches[activeIndex]);
      } else {
        closeMenu();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    }
  });

  // Mouse hover on items updates activeIndex
  menuEl.addEventListener('mousemove', (e) => {
    const itemEl = e.target.closest('.autocomplete-item');
    if (!itemEl) return;
    const idx = parseInt(itemEl.dataset.index, 10);
    if (!isNaN(idx) && idx !== activeIndex) {
      activeIndex = idx;
      updateActiveItem();
    }
  });

  // Mouse click on item selects it (mousedown prevents input blur before selection)
  menuEl.addEventListener('mousedown', (e) => {
    const itemEl = e.target.closest('.autocomplete-item');
    if (!itemEl) return;
    e.preventDefault();
    const idx = parseInt(itemEl.dataset.index, 10);
    if (!isNaN(idx) && currentMatches[idx]) {
      selectMatch(currentMatches[idx]);
    }
  });
}

function setupAutocompletes() {
  setupAutocomplete(bookEditorInput, editorAutocompleteMenu, getUniqueEditors);
  setupAutocomplete(bookAuthorInput, authorAutocompleteMenu, getUniqueAuthors);
}

/**
 * Synchronize the floating batch action bar visibility and counts
 */
function updateSelectionBar() {
  if (!selectionBar) return;
  const count = selectedBookIds.size;

  if (count > 0 && currentView === 'table') {
    selectionCount.textContent = `${count} ${count > 1 ? 'books' : 'book'} selected`;
    if (selectionDeleteLabel) {
      selectionDeleteLabel.textContent = `Delete (${count})`;
    }
    selectionBar.classList.add('active');
  } else {
    selectionBar.classList.remove('active');
  }
}

/**
 * Synchronize the table header 'select all' checkbox state (checked, unchecked, or indeterminate)
 */
function syncSelectAllCheckbox() {
  const selectAllCb = document.getElementById('select-all-checkbox');
  if (!selectAllCb) return;

  const rowCbs = Array.from(booksContainer.querySelectorAll('.book-row-checkbox'));
  if (rowCbs.length === 0) {
    selectAllCb.checked = false;
    selectAllCb.indeterminate = false;
    return;
  }

  const checkedCount = rowCbs.filter(cb => cb.checked).length;
  if (checkedCount === rowCbs.length) {
    selectAllCb.checked = true;
    selectAllCb.indeterminate = false;
  } else if (checkedCount > 0) {
    selectAllCb.checked = false;
    selectAllCb.indeterminate = true;
  } else {
    selectAllCb.checked = false;
    selectAllCb.indeterminate = false;
  }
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
  updateSelectionBar();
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
  let other = 0;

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
    else other++;
  }

  statTotal.textContent = books.length;
  statOwned.textContent = owned;
  statWishlist.textContent = wishlist;
  if (statLent) statLent.textContent = lent;
  if (statBorrowed) statBorrowed.textContent = borrowed;
  statManga.textContent = manga;
  statBd.textContent = bd;
  statComic.textContent = comic;
  if (statOther) statOther.textContent = other;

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

    // Status filter (Owned represents total ownership: Owned at home + Lent out)
    if (statusFilter !== 'ALL') {
      if (statusFilter === 'Owned') {
        if (book.status !== 'Owned' && book.status !== 'Lent') return false;
      } else if (book.status !== statusFilter) {
        return false;
      }
    }

    // Search query
    if (searchQuery) {
      if (strictTitleMatch) {
        if ((book.title || '').trim().toLowerCase() !== searchQuery) {
          return false;
        }
      } else {
        const matchTitle = (book.title || '').toLowerCase().includes(searchQuery);
        const matchSubtitle = (book.subtitle || '').toLowerCase().includes(searchQuery);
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
        if (!matchTitle && !matchSubtitle && !matchAuthor && !matchEditor && !matchVolume && !matchIsbn && !matchPublished && !matchNotes) {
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
        return (a.addedAt || '').localeCompare(b.addedAt || '');
      case 'added-desc':
      default:
        return (b.addedAt || '').localeCompare(a.addedAt || '');
    }
  });

  return result;
}

/**
 * Render the main book listing
 */
function render() {
  updateStats();
  updateSelectionBar();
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
 * Safely format category/kind string into sanitized badge CSS class
 */
function getKindBadgeClass(kind) {
  const safe = String(kind || 'other').toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return `badge-${safe || 'other'}`;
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
    series.latestAdded = Math.max(...series.books.map(b => Date.parse(b.addedAt || 0) || 0));
    series.earliestAdded = Math.min(...series.books.map(b => Date.parse(b.addedAt || 0) || 0));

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
    const kindClass = getKindBadgeClass(series.kind);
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
          <span class="series-count-badge">${series.books.length} VOLUMES</span>
        </div>

        <h3 class="series-card-title" title="${escapeHtml(series.title)}">${escapeHtml(series.title)}</h3>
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
    const kindClass = getKindBadgeClass(book.kind);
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

        <h3 class="book-card-title" title="${escapeHtml(book.title)}">${escapeHtml(book.title)}</h3>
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
    const kindClass = getKindBadgeClass(book.kind);
    const statusInfo = getStatusBadgeInfo(book.status);
    const actionInfo = getQuickActionInfo(book.status);
    const volumeVal = (book.volume && book.volume.trim()) ? book.volume.trim() : 'HS';
    const isSelected = selectedBookIds.has(book.id);
    const selectedClass = isSelected ? ' selected-row' : '';

    return `
      <tr data-id="${escapeHtml(book.id)}" class="${selectedClass}">
        <td class="col-checkbox" data-no-edit="true">
          <input type="checkbox" class="table-checkbox book-row-checkbox" data-id="${escapeHtml(book.id)}" ${isSelected ? 'checked' : ''} title="Select this book">
        </td>
        <td class="col-type"><span class="badge ${kindClass}">${escapeHtml(book.kind)}</span></td>
        <td class="col-title"><strong>${escapeHtml(book.title)}</strong></td>
        <td class="col-volume">${escapeHtml(volumeVal)}</td>
        <td class="col-author">${escapeHtml(book.author || '—')}</td>
        <td class="col-editor">${escapeHtml(book.editor || '—')}</td>
        <td class="col-status">
          <button type="button" class="badge ${statusInfo.className}" data-action="toggle-status" data-id="${escapeHtml(book.id)}" title="${actionInfo.title}">
            ${statusInfo.icon}
          </button>
        </td>
        <td class="col-actions">
          <div class="table-actions-wrapper">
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
            <th class="col-checkbox">
              <input type="checkbox" id="select-all-checkbox" class="table-checkbox" title="Select / Deselect all visible books">
            </th>
            <th class="col-type">Type</th>
            <th class="col-title">Title</th>
            <th class="col-volume">Volume</th>
            <th class="col-author">Author</th>
            <th class="col-editor">Publisher</th>
            <th class="col-status">Status</th>
            <th class="col-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;

  syncSelectAllCheckbox();
  updateSelectionBar();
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
    bookSubtitleInput.value = bookToEdit.subtitle || '';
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
    bookSubtitleInput.value = '';
    bookIsbnInput.value = '';
    bookPublishedInput.value = '';
  }

  clearTitleError();
  bookIsbnInput.classList.remove('input-error');
  bookPublishedInput.classList.remove('input-error');
  bookVolumeInput.classList.remove('input-error');
  closeAllAutocompletes();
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
  bookIsbnInput.classList.remove('input-error');
  bookPublishedInput.classList.remove('input-error');
  bookVolumeInput.classList.remove('input-error');
  closeAllCustomSelects();
  closeAllAutocompletes();
  bookModal.classList.remove('active');
}

/**
 * Custom validation error handling for inputs
 */
function showInputError(inputEl, msg) {
  inputEl.classList.remove('input-error');
  void inputEl.offsetWidth; // Trigger reflow for shake animation
  inputEl.classList.add('input-error');
  inputEl.focus();
  showToast(msg);
}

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
 * Extract clean alphanumeric characters from ISBN for strict duplicate comparison
 */
function getCleanIsbn(isbnStr) {
  if (!isbnStr || typeof isbnStr !== 'string') return '';
  return isbnStr.replace(/[^0-9X]/gi, '').toUpperCase();
}

/**
 * Normalize string for case-insensitive and whitespace-tolerant duplicate comparison
 */
function normStr(str) {
  return (str || '').trim().toLowerCase();
}

/**
 * Handle form submit (Add or Edit with batch volume support and anti-duplicate guards)
 */
function handleFormSubmit(e) {
  e.preventDefault();

  const id = bookIdInput.value;
  let publishedVal = bookPublishedInput.value.trim();
  if (publishedVal) {
    const dateMatch = publishedVal.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (!dateMatch) {
      showInputError(bookPublishedInput, 'Date must be in dd/mm/yyyy format (e.g. 23/05/1993)');
      return;
    }

    const day = parseInt(dateMatch[1], 10);
    const month = parseInt(dateMatch[2], 10);
    const year = parseInt(dateMatch[3], 10);

    if (year < 1800 || year > 2100) {
      showInputError(bookPublishedInput, 'Year must be between 1800 and 2100');
      return;
    }

    if (month < 1 || month > 12) {
      showInputError(bookPublishedInput, 'Invalid month: must be between 01 and 12 (dd/mm/yyyy)');
      return;
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    if (day < 1 || day > daysInMonth) {
      showInputError(bookPublishedInput, `Invalid day: month ${String(month).padStart(2, '0')} has ${daysInMonth} days`);
      return;
    }

    publishedVal = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  }

  // Validate ISBN if provided
  let isbnVal = bookIsbnInput.value.trim();
  if (isbnVal) {
    const cleanIsbn = isbnVal.replace(/[^0-9X]/gi, '').toUpperCase();

    if (cleanIsbn.length !== 10 && cleanIsbn.length !== 13) {
      showInputError(
        bookIsbnInput,
        `Invalid ISBN length: must contain 10 or 13 digits (found ${cleanIsbn.length})`
      );
      return;
    }

    if (cleanIsbn.length === 13 && !/^\d{13}$/.test(cleanIsbn)) {
      showInputError(bookIsbnInput, 'Invalid ISBN-13: must contain only digits (0-9)');
      return;
    }

    if (cleanIsbn.length === 10 && !/^\d{9}[\dX]$/.test(cleanIsbn)) {
      showInputError(bookIsbnInput, 'Invalid ISBN-10: check digit "X" can only be at the end');
      return;
    }

    if (!isValidIsbnChecksum(cleanIsbn)) {
      showInputError(bookIsbnInput, 'Invalid ISBN: checksum verification failed (check for typos)');
      return;
    }

    isbnVal = normalizeIsbn(isbnVal);
  }

  const bookData = {
    title: bookTitleInput.value.trim(),
    subtitle: bookSubtitleInput.value.trim(),
    kind: bookKindInput.value,
    status: bookStatusInput.value,
    volume: bookVolumeInput.value.trim(),
    editor: bookEditorInput.value.trim(),
    author: bookAuthorInput.value.trim(),
    isbn: isbnVal,
    published: publishedVal,
    notes: bookNotesInput.value.trim()
  };

  if (!bookData.title) {
    showTitleError('Please fill out this field');
    return;
  }

  const cleanIsbnInput = getCleanIsbn(isbnVal);

  // 1. Check duplicate ISBN against other books in the library
  if (cleanIsbnInput) {
    const duplicateIsbnBook = books.find(b =>
      b.id !== id && getCleanIsbn(b.isbn) === cleanIsbnInput
    );
    if (duplicateIsbnBook) {
      const volText = duplicateIsbnBook.volume ? ` (Volume ${duplicateIsbnBook.volume})` : '';
      showInputError(
        bookIsbnInput,
        `This ISBN is already assigned to "${duplicateIsbnBook.title}"${volText}`
      );
      return;
    }
  }

  const volumes = parseVolumes(bookData.volume);

  // Guard against assigning a single ISBN across multiple batch volumes
  if (!id && volumes.length > 1 && cleanIsbnInput) {
    showInputError(
      bookIsbnInput,
      'An ISBN is unique to a single volume and cannot be applied to a batch. Clear this field or add volumes individually.'
    );
    return;
  }

  if (id) {
    // Mode EDIT
    // In edit mode, batch creation syntax is not permitted (you are editing a single book)
    if (volumes.length > 1) {
      showInputError(
        bookVolumeInput,
        'Batch creation (e.g. 1-3) is only allowed when adding new books, not when editing'
      );
      return;
    }

    // Check duplicate {Type, Title, Subtitle, Volume} against other books
    const duplicateBook = books.find(b =>
      b.id !== id &&
      normStr(b.kind) === normStr(bookData.kind) &&
      normStr(b.title) === normStr(bookData.title) &&
      normStr(b.subtitle) === normStr(bookData.subtitle) &&
      normStr(b.volume) === normStr(bookData.volume)
    );

    if (duplicateBook) {
      const volText = bookData.volume ? ` (Volume ${bookData.volume})` : '';
      showInputError(
        bookVolumeInput,
        `"${bookData.title}"${volText} already exists in your library`
      );
      return;
    }

    // Update existing book
    const index = books.findIndex(b => b.id === id);
    if (index !== -1) {
      books[index] = {
        ...books[index],
        ...bookData,
        volume: volumes[0],
        updatedAt: new Date().toISOString()
      };
      showToast(`Updated "${bookData.title}"`);
    }
  } else {
    // Mode ADD
    // 1. Check if the batch input itself has duplicate volume entries (e.g. "1; 1")
    const seenBatchVolumes = new Set();
    for (const vol of volumes) {
      const normVol = normStr(vol);
      if (seenBatchVolumes.has(normVol)) {
        showInputError(bookVolumeInput, `Duplicate volume "${vol || 'HS'}" in batch list`);
        return;
      }
      seenBatchVolumes.add(normVol);
    }

    // 2. Check each volume against existing books in the library
    for (const vol of volumes) {
      const duplicateBook = books.find(b =>
        normStr(b.kind) === normStr(bookData.kind) &&
        normStr(b.title) === normStr(bookData.title) &&
        normStr(b.subtitle) === normStr(bookData.subtitle) &&
        normStr(b.volume) === normStr(vol)
      );

      if (duplicateBook) {
        if (volumes.length > 1) {
          showInputError(
            bookVolumeInput,
            `Cannot add batch: Volume ${vol || 'HS'} already exists for "${bookData.title}"`
          );
        } else {
          const volText = vol ? ` (Volume ${vol})` : '';
          showInputError(
            bookVolumeInput,
            `"${bookData.title}"${volText} already exists in your library`
          );
        }
        return;
      }
    }

    // All checks passed -> add new book(s)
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
    selectedBookIds.delete(id);
    saveBooks();
    setExportAlert(true);
    updateSelectionBar();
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

      // Strict schema validation, enum whitelisting, and type sanitization
      const validBooks = imported.map((item, idx) => {
        const rawKind = item && item.kind ? String(item.kind).trim() : 'Other';
        const rawStatus = item && item.status ? String(item.status).trim() : 'Owned';

        const kind = ALLOWED_KINDS.includes(rawKind) ? rawKind : 'Other';
        const status = ALLOWED_STATUSES.includes(rawStatus) ? rawStatus : 'Owned';

        return {
          id: item && item.id ? String(item.id).trim() : generateBookId(idx),
          title: item && item.title ? String(item.title).trim() : 'Untitled',
          subtitle: item && item.subtitle ? String(item.subtitle).trim() : '',
          kind: kind,
          status: status,
          volume: item && item.volume !== undefined && item.volume !== null ? String(item.volume).trim() : '',
          editor: item && item.editor ? String(item.editor).trim() : '',
          author: item && item.author ? String(item.author).trim() : '',
          isbn: normalizeIsbn(item && item.isbn ? String(item.isbn) : ''),
          published: item && item.published ? String(item.published).trim() : '',
          notes: item && item.notes ? String(item.notes).trim() : '',
          addedAt: item && item.addedAt ? String(item.addedAt).trim() : new Date().toISOString()
        };
      });

      const confirmed = window.confirm(
        `Importing this file will replace your current library with the ${validBooks.length} book(s) from the file.\n\n` +
        `Do you want to proceed?`
      );

      if (!confirmed) {
        return;
      }

      books = validBooks;
      selectedBookIds.clear();
      saveBooks();
      setExportAlert(false);
      updateSelectionBar();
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
 * Validate official ISBN checksum according to ISO 2108:
 * - ISBN-13 uses Modulo 10 with alternating weights 1 and 3
 * - ISBN-10 uses Modulo 11 with descending weights 10 down to 1
 */
function isValidIsbnChecksum(clean) {
  if (clean.length === 13) {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = parseInt(clean[i], 10);
      sum += (i % 2 === 0) ? digit : digit * 3;
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    return checkDigit === parseInt(clean[12], 10);
  }

  if (clean.length === 10) {
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      sum += parseInt(clean[i], 10) * (10 - i);
    }
    const lastChar = clean[9].toUpperCase();
    const checkDigit = lastChar === 'X' ? 10 : parseInt(lastChar, 10);
    sum += checkDigit;
    return (sum % 11) === 0;
  }

  return false;
}

/**
 * Normalize and format an ISBN string (e.g. 9782876952058 or 978-1234567890 -> standard formatted ISBN)
 * Performs strict structural validation: if hyphens are missing, incomplete, or misplaced,
 * it cleans and recalculates the proper standard ISBN mask.
 * Returns formatted string, or empty string if empty.
 */
function normalizeIsbn(isbnStr) {
  if (!isbnStr || typeof isbnStr !== 'string') return '';
  const raw = isbnStr.trim();
  if (!raw) return '';

  const clean = raw.replace(/[^0-9X]/gi, '').toUpperCase();

  // Helper: validate whether existing hyphen placement is structurally compliant with ISO 2108
  function isStructurallyValidIsbn13(parts) {
    if (parts.length !== 5) return false;
    // Prefix must be exactly 978 or 979 (3 digits)
    if (parts[0] !== '978' && parts[0] !== '979') return false;
    // Country/Group must be 1 to 5 digits
    if (parts[1].length < 1 || parts[1].length > 5) return false;
    // For French language books (978-2), group must be strictly '2'
    if (parts[0] === '978' && clean.startsWith('9782') && parts[1] !== '2') return false;
    // For French language books (979-10), group must be strictly '10'
    if (parts[0] === '979' && clean.startsWith('97910') && parts[1] !== '10') return false;
    // Publisher/Registrant must be 2 to 7 digits
    if (parts[2].length < 2 || parts[2].length > 7) return false;
    // Title/Publication item must be 1 to 6 digits
    if (parts[3].length < 1 || parts[3].length > 6) return false;
    // Checksum must be exactly 1 digit (0-9)
    if (parts[4].length !== 1 || !/^[0-9]$/.test(parts[4])) return false;
    return true;
  }

  function isStructurallyValidIsbn10(parts) {
    if (parts.length !== 4) return false;
    // Country/Group must be 1 to 5 digits
    if (parts[0].length < 1 || parts[0].length > 5) return false;
    // Publisher/Registrant must be 2 to 7 digits
    if (parts[1].length < 2 || parts[1].length > 7) return false;
    // Title/Publication item must be 1 to 6 digits
    if (parts[2].length < 1 || parts[2].length > 6) return false;
    // Checksum must be exactly 1 character (0-9 or X)
    if (parts[3].length !== 1 || !/^[0-9X]$/i.test(parts[3])) return false;
    return true;
  }

  // 1. If already structurally valid with hyphens, preserve exact segmentation
  const hyphenParts = raw.split('-');
  if (clean.length === 13 && isStructurallyValidIsbn13(hyphenParts)) {
    return raw;
  }
  if (clean.length === 10 && isStructurallyValidIsbn10(hyphenParts)) {
    return raw;
  }

  // 2. If entered with valid space separation (e.g. "978 2 87695 205 8"), convert to hyphens
  const spaceParts = raw.split(/\s+/);
  if (clean.length === 13 && isStructurallyValidIsbn13(spaceParts)) {
    return spaceParts.join('-');
  }
  if (clean.length === 10 && isStructurallyValidIsbn10(spaceParts)) {
    return spaceParts.join('-');
  }

  // 3. Re-structure and format unmasked or misplaced/partially-masked 13-digit ISBN
  if (clean.length === 13) {
    if (clean.startsWith('9782')) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 4)}-${clean.slice(4, 9)}-${clean.slice(9, 12)}-${clean.slice(12, 13)}`;
    }
    if (clean.startsWith('97910')) {
      return `${clean.slice(0, 3)}-${clean.slice(3, 5)}-${clean.slice(5, 9)}-${clean.slice(9, 12)}-${clean.slice(12, 13)}`;
    }
    return `${clean.slice(0, 3)}-${clean.slice(3, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}-${clean.slice(12, 13)}`;
  }

  // 4. Re-structure and format unmasked or misplaced/partially-masked 10-digit ISBN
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
 * Helper to escape HTML characters safely (handles strings, numbers including 0, null/undefined)
 */
function escapeHtml(text) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Start application
window.addEventListener('DOMContentLoaded', init);
