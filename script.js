// Phone Contact Backup Application
// Single-file, self-contained web app for managing phone contacts

/*
USAGE INSTRUCTIONS:
1. Open the HTML file directly in any modern browser (double-click index.html)
2. Add contacts using the form, edit or delete them as needed
3. Export contacts: Click "Export" to download all contacts as JSON or vCard
4. Import contacts: Click "Import" to upload a previously exported JSON file
5. localStorage key is "contacts_backup_v1" to allow for future data migration if needed

HOW TO TEST:
- Click "Sample Data" to populate 5 realistic contacts
- Export to JSON to see the expected format
- Export to vCard to see vCard format for individual contacts
*/

(function() {
    'use strict';
    
    // App state and constants
    const STORAGE_KEY = 'contacts_backup_v1';
    let contacts = [];
    let editContactId = null;
    let searchTerm = '';
    let sortBy = 'name-asc';
    let debounceTimer = null;
    
    // DOM Elements
    const elements = {
        // Forms
        contactForm: document.getElementById('contact-form'),
        editContactForm: document.getElementById('edit-contact-form'),
        
        // Inputs
        nameInput: document.getElementById('name'),
        phoneInput: document.getElementById('phone'),
        emailInput: document.getElementById('email'),
        avatarInput: document.getElementById('avatar'),
        notesInput: document.getElementById('notes'),
        editNameInput: document.getElementById('edit-name'),
        editPhoneInput: document.getElementById('edit-phone'),
        editEmailInput: document.getElementById('edit-email'),
        editAvatarInput: document.getElementById('edit-avatar'),
        editNotesInput: document.getElementById('edit-notes'),
        editFavoriteInput: document.getElementById('edit-favorite'),
        editIdInput: document.getElementById('edit-id'),
        
        // Buttons
        importBtn: document.getElementById('import-btn'),
        exportBtn: document.getElementById('export-btn'),
        sampleDataBtn: document.getElementById('sample-data-btn'),
        addContactHeroBtn: document.getElementById('add-contact-hero-btn'),
        addFirstContactBtn: document.getElementById('add-first-contact-btn'),
        learnMoreBtn: document.getElementById('learn-more-btn'),
        editModalClose: document.getElementById('edit-modal-close'),
        editCancelBtn: document.getElementById('edit-cancel-btn'),
        
        // Containers
        contactList: document.getElementById('contact-list'),
        emptyState: document.getElementById('empty-state'),
        contactListSection: document.getElementById('contact-list-section'),
        editModal: document.getElementById('edit-modal'),
        toastContainer: document.getElementById('toast-container'),
        fileInput: document.getElementById('file-input'),
        
        // Search & Sort
        searchInput: document.getElementById('search-input'),
        sortSelect: document.getElementById('sort-select'),
        
        // Stats
        totalContacts: document.getElementById('total-contacts'),
        favoriteContacts: document.getElementById('favorite-contacts'),
        contactCountBadge: document.getElementById('contact-count-badge'),
        currentYear: document.getElementById('current-year')
    };
    
    // Utility functions
    function formatPhoneForDisplay(phone) {
        if (!phone) return '';
        
        // Simple formatting for display
        const digits = phone.replace(/\D/g, '');
        if (digits.length === 11 && digits.startsWith('1')) {
            // US/Canada format
            return `+1 (${digits.substring(1, 4)}) ${digits.substring(4, 7)}-${digits.substring(7)}`;
        } else if (digits.length === 10) {
            return `(${digits.substring(0, 3)}) ${digits.substring(3, 6)}-${digits.substring(6)}`;
        }
        return phone;
    }
    
    function humanizeDate(dateString) {
        if (!dateString) return 'unknown';
        
        try {
            const date = new Date(dateString);
            const now = new Date();
            const diffMs = now - date;
            const diffSec = Math.floor(diffMs / 1000);
            const diffMin = Math.floor(diffSec / 60);
            const diffHour = Math.floor(diffMin / 60);
            const diffDay = Math.floor(diffHour / 24);
            
            if (diffSec < 60) return 'just now';
            if (diffMin < 60) return `${diffMin}m ago`;
            if (diffHour < 24) return `${diffHour}h ago`;
            if (diffDay < 7) return `${diffDay}d ago`;
            if (diffDay < 30) return `${Math.floor(diffDay / 7)}w ago`;
            if (diffDay < 365) return `${Math.floor(diffDay / 30)}mo ago`;
            return `${Math.floor(diffDay / 365)}y ago`;
        } catch (e) {
            return 'unknown';
        }
    }
    
    function escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    const API_BASE = 'http://localhost:3000/api';

    async function apiRequest(method, path, body) {
        const url = `${API_BASE}${path}`;
        const opts = {
            method,
            headers: { 'Content-Type': 'application/json' }
        };
        if (body !== undefined) opts.body = JSON.stringify(body);
        const controller = new AbortController();
        const id = setTimeout(() => controller.abort(), 3000);
        try {
            const res = await fetch(url, Object.assign(opts, { signal: controller.signal }));
            clearTimeout(id);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return await res.json();
        } catch (err) {
            clearTimeout(id);
            throw err;
        }
    }

    // Initialize the app
    async function init() {
        // Check if all required elements exist
        if (!elements.currentYear) {
            console.error('Critical element not found');
            return;
        }
        
        // Set current year in footer
        elements.currentYear.textContent = new Date().getFullYear();
        
        // Load contacts from server if available, otherwise localStorage
        await loadContacts();
        
        // Set up event listeners
        setupEventListeners();
        
        // Render initial UI
        renderContacts();
        updateStats();
        
        // Show empty state if no contacts
        toggleEmptyState();
    }
    
    // Set up all event listeners
    function setupEventListeners() {
        // Form submissions
        if (elements.contactForm) {
            elements.contactForm.addEventListener('submit', handleAddContact);
        }
        
        if (elements.editContactForm) {
            elements.editContactForm.addEventListener('submit', handleEditContact);
        }
        
        // Button clicks
        if (elements.importBtn) {
            elements.importBtn.addEventListener('click', () => elements.fileInput.click());
        }
        
        if (elements.exportBtn) {
            elements.exportBtn.addEventListener('click', showExportOptions);
        }
        
        if (elements.sampleDataBtn) {
            elements.sampleDataBtn.addEventListener('click', addSampleData);
        }
        
        if (elements.addContactHeroBtn) {
            elements.addContactHeroBtn.addEventListener('click', scrollToAddForm);
        }
        
        if (elements.addFirstContactBtn) {
            elements.addFirstContactBtn.addEventListener('click', scrollToAddForm);
        }
        
        if (elements.learnMoreBtn) {
            elements.learnMoreBtn.addEventListener('click', showLearnMore);
        }
        
        if (elements.editModalClose) {
            elements.editModalClose.addEventListener('click', closeEditModal);
        }
        
        if (elements.editCancelBtn) {
            elements.editCancelBtn.addEventListener('click', closeEditModal);
        }
        
        // File input for import
        if (elements.fileInput) {
            elements.fileInput.addEventListener('change', handleFileImport);
        }
        
        // Search and sort
        if (elements.searchInput) {
            elements.searchInput.addEventListener('input', handleSearch);
        }
        
        if (elements.sortSelect) {
            elements.sortSelect.addEventListener('change', handleSortChange);
        }
        
        // Modal close on ESC
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && elements.editModal && elements.editModal.classList.contains('show')) {
                closeEditModal();
            }
        });
        
        // Close modal on outside click
        if (elements.editModal) {
            elements.editModal.addEventListener('click', (e) => {
                if (e.target === elements.editModal) {
                    closeEditModal();
                }
            });
        }
    }
    
    // Load contacts from server if available, otherwise localStorage
    async function loadContacts() {
        // Try server first
        try {
            const res = await apiRequest('GET', '/contacts');
            if (res && Array.isArray(res.contacts)) {
                contacts = res.contacts.map(contact => ({
                    id: contact.id || generateId(),
                    name: contact.name || '',
                    phone: contact.phone || '',
                    email: contact.email || '',
                    avatar: contact.avatar || '',
                    notes: contact.notes || '',
                    favorite: Boolean(contact.favorite),
                    created: contact.created || new Date().toISOString(),
                    updated: contact.updated || new Date().toISOString()
                }));
                // Mirror to localStorage for offline use
                saveContacts();
                return;
            }
        } catch (err) {
            // server unavailable; fall back to localStorage
            console.info('Server not available, falling back to localStorage');
        }

        try {
            const data = localStorage.getItem(STORAGE_KEY);
            if (data) {
                const parsed = JSON.parse(data);
                contacts = parsed.contacts || [];
                contacts = contacts.map(contact => ({
                    id: contact.id || generateId(),
                    name: contact.name || '',
                    phone: contact.phone || '',
                    email: contact.email || '',
                    avatar: contact.avatar || '',
                    notes: contact.notes || '',
                    favorite: Boolean(contact.favorite),
                    created: contact.created || new Date().toISOString(),
                    updated: contact.updated || new Date().toISOString()
                }));
            }
        } catch (error) {
            console.error('Error loading contacts:', error);
            showToast('Error loading contacts from storage', 'error');
            contacts = [];
        }
    }
    
    // Save contacts to localStorage (used for offline mirror)
    function saveContacts() {
        try {
            const data = { version: '1.0', contacts: contacts };
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (error) {
            console.error('Error saving contacts:', error);
            showToast('Error saving contacts', 'error');
        }
    }
    
    // Generate a simple UUID v4-like ID
    function generateId() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    }
    
    // Normalize phone number to E.164-lite format
    function normalizePhoneNumber(phone) {
        if (!phone) return '';
        
        // Remove all non-digit characters except leading +
        let normalized = phone.trim();
        
        // If starts with +, keep it
        const hasPlus = normalized.startsWith('+');
        if (hasPlus) {
            normalized = '+' + normalized.slice(1).replace(/\D/g, '');
        } else {
            normalized = normalized.replace(/\D/g, '');
            
            // If it's 10 digits and starts with 1, assume it's US/Canada
            if (normalized.length === 10) {
                normalized = '+1' + normalized;
            } else if (normalized.length === 11 && normalized.startsWith('1')) {
                normalized = '+' + normalized;
            }
            // Otherwise leave as is (will be validated)
        }
        
        return normalized;
    }
    
    // Validate phone number
    function validatePhoneNumber(phone) {
        if (!phone) return false;
        
        const normalized = normalizePhoneNumber(phone);
        // Basic validation: at least 10 digits total
        const digits = normalized.replace(/\D/g, '');
        return digits.length >= 10;
    }
    
    // Check for duplicate contacts
    function checkForDuplicates(contact, excludeId = null) {
        if (!contact || !contact.phone) return [];
        
        const normalizedPhone = normalizePhoneNumber(contact.phone);
        
        return contacts.filter(c => {
            if (excludeId && c.id === excludeId) return false;
            
            // Check by phone
            if (normalizePhoneNumber(c.phone) === normalizedPhone) {
                return true;
            }
            
            // Check by name and email (if both provided)
            if (contact.email && c.email && 
                contact.name.toLowerCase() === c.name.toLowerCase() &&
                contact.email.toLowerCase() === c.email.toLowerCase()) {
                return true;
            }
            
            return false;
        });
    }
    
    // Handle add contact form submission
    async function handleAddContact(e) {
        e.preventDefault();
        
        if (!elements.nameInput || !elements.phoneInput) return;
        
        // Get form values
        const contact = {
            name: elements.nameInput.value.trim(),
            phone: elements.phoneInput.value.trim(),
            email: elements.emailInput.value.trim(),
            avatar: elements.avatarInput.value.trim(),
            notes: elements.notesInput.value.trim()
        };
        
        // Validate required fields
        if (!contact.name) {
            showToast('Name is required', 'error');
            elements.nameInput.focus();
            return;
        }
        
        if (!contact.phone) {
            showToast('Phone number is required', 'error');
            elements.phoneInput.focus();
            return;
        }
        
        if (!validatePhoneNumber(contact.phone)) {
            showToast('Please enter a valid phone number', 'error');
            elements.phoneInput.focus();
            return;
        }
        
        // Check for duplicates
        const duplicates = checkForDuplicates(contact);
        if (duplicates.length > 0) {
            if (!confirm('A contact with this phone number or name/email already exists. Add anyway?')) {
                return;
            }
        }
        
        // Create new contact object
        const now = new Date().toISOString();
        const newContact = {
            id: generateId(),
            name: contact.name,
            phone: normalizePhoneNumber(contact.phone),
            email: contact.email,
            avatar: contact.avatar,
            notes: contact.notes,
            favorite: false,
            created: now,
            updated: now
        };
        
        // Try to POST to server; if fails, fall back to local
        try {
            const res = await apiRequest('POST', '/contacts', newContact);
            // server returns created contact
            contacts.push(res);
        } catch (err) {
            contacts.push(newContact);
            console.info('Add: server unavailable, saved locally');
        }

        // Save and update UI
        saveContacts();
        renderContacts();
        updateStats();
        toggleEmptyState();
        
        // Reset form
        if (elements.contactForm) {
            elements.contactForm.reset();
        }
        
        // Show success message
        showToast(`Contact "${contact.name}" added successfully`, 'success');
        
        // Scroll to show new contact
        setTimeout(() => {
            const newContactElement = document.getElementById(`contact-${newContact.id}`);
            if (newContactElement) {
                newContactElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }, 100);
    }
    
    // Handle edit contact form submission
    async function handleEditContact(e) {
        e.preventDefault();
        
        if (!editContactId || !elements.editNameInput || !elements.editPhoneInput) return;
        
        // Find the contact to edit
        const contactIndex = contacts.findIndex(c => c.id === editContactId);
        if (contactIndex === -1) return;
        
        // Get form values
        const updatedContact = {
            name: elements.editNameInput.value.trim(),
            phone: elements.editPhoneInput.value.trim(),
            email: elements.editEmailInput.value.trim(),
            avatar: elements.editAvatarInput.value.trim(),
            notes: elements.editNotesInput.value.trim(),
            favorite: elements.editFavoriteInput ? elements.editFavoriteInput.checked : false
        };
        
        // Validate required fields
        if (!updatedContact.name) {
            showToast('Name is required', 'error');
            elements.editNameInput.focus();
            return;
        }
        
        if (!updatedContact.phone) {
            showToast('Phone number is required', 'error');
            elements.editPhoneInput.focus();
            return;
        }
        
        if (!validatePhoneNumber(updatedContact.phone)) {
            showToast('Please enter a valid phone number', 'error');
            elements.editPhoneInput.focus();
            return;
        }
        
        // Check for duplicates (excluding current contact)
        const duplicates = checkForDuplicates(updatedContact, editContactId);
        if (duplicates.length > 0) {
            if (!confirm('A different contact with this phone number or name/email already exists. Update anyway?')) {
                return;
            }
        }
        
        // Update contact on server if possible, otherwise local
        const payload = Object.assign({}, contacts[contactIndex], {
            name: updatedContact.name,
            phone: normalizePhoneNumber(updatedContact.phone),
            email: updatedContact.email,
            avatar: updatedContact.avatar,
            notes: updatedContact.notes,
            favorite: updatedContact.favorite
        });

        try {
            const res = await apiRequest('PUT', `/contacts/${editContactId}`, payload);
            contacts[contactIndex] = res;
        } catch (err) {
            contacts[contactIndex] = Object.assign({}, payload, { updated: new Date().toISOString() });
            console.info('Edit: server unavailable, saved locally');
        }

        // Save and update UI
        saveContacts();
        renderContacts();
        updateStats();
        
        // Close modal
        closeEditModal();
        
        // Show success message
        showToast(`Contact "${updatedContact.name}" updated successfully`, 'success');
    }
    
    // Handle search input with debouncing
    function handleSearch(e) {
        searchTerm = e.target.value.toLowerCase();
        
        // Debounce the search to improve performance
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            renderContacts();
        }, 300);
    }
    
    // Handle sort change
    function handleSortChange(e) {
        sortBy = e.target.value;
        renderContacts();
    }
    
    // Filter and sort contacts based on current search and sort settings
    function getFilteredAndSortedContacts() {
        let filtered = contacts;
        
        // Apply search filter
        if (searchTerm) {
            filtered = contacts.filter(contact => {
                return (
                    contact.name.toLowerCase().includes(searchTerm) ||
                    contact.phone.toLowerCase().includes(searchTerm) ||
                    (contact.email && contact.email.toLowerCase().includes(searchTerm)) ||
                    (contact.notes && contact.notes.toLowerCase().includes(searchTerm))
                );
            });
        }
        
        // Apply sorting
        filtered.sort((a, b) => {
            switch (sortBy) {
                case 'name-asc':
                    return a.name.localeCompare(b.name);
                case 'name-desc':
                    return b.name.localeCompare(a.name);
                case 'date-newest':
                    return new Date(b.created) - new Date(a.created);
                case 'date-oldest':
                    return new Date(a.created) - new Date(b.created);
                default:
                    return 0;
            }
        });
        
        return filtered;
    }
    
    // Render contacts list
    function renderContacts() {
        if (!elements.contactList || !elements.contactCountBadge || !elements.contactListSection || !elements.emptyState) {
            return;
        }
        
        const filteredContacts = getFilteredAndSortedContacts();
        
        // Update contact count badge
        const totalCount = contacts.length;
        const filteredCount = filteredContacts.length;
        if (totalCount === filteredCount) {
            elements.contactCountBadge.textContent = `${totalCount}`;
        } else {
            elements.contactCountBadge.textContent = `${filteredCount} of ${totalCount}`;
        }
        
        // Clear current list
        elements.contactList.innerHTML = '';
        
        // Render each contact
        filteredContacts.forEach(contact => {
            const contactElement = createContactElement(contact);
            if (contactElement) {
                elements.contactList.appendChild(contactElement);
            }
        });
        
        // Show/hide empty state
        toggleEmptyState();
    }
    
    // Create HTML element for a contact
    function createContactElement(contact) {
        if (!contact || !contact.id) return null;
        
        const div = document.createElement('div');
        div.className = 'contact-card';
        div.id = `contact-${contact.id}`;
        
        // Get initials for avatar fallback
        const initials = (contact.name || '')
            .split(' ')
            .map(part => (part ? part[0] : ''))
            .join('')
            .toUpperCase()
            .substring(0, 2);
        
        // Format phone number for display
        const displayPhone = formatPhoneForDisplay(contact.phone);
        
        // Humanize date
        const updatedDate = humanizeDate(contact.updated);
        const avatarHtml = contact.avatar ?
            `<img src="${escapeHtml(contact.avatar)}" alt="${escapeHtml(contact.name)}" loading="lazy">` :
            `<span>${initials}</span>`;

        div.innerHTML = `
            <div class="contact-header">
                <div class="contact-info">
                    <div class="avatar">${avatarHtml}</div>
                    <div class="contact-details">
                        <div class="contact-name">
                            ${escapeHtml(contact.name)}
                            ${contact.favorite ? '<i class="fas fa-star" style="color: var(--warning); margin-left: 0.5rem;"></i>' : ''}
                        </div>
                        <div class="contact-meta">
                            <div class="contact-field">
                                <i class="fas fa-phone"></i>
                                <span>${escapeHtml(displayPhone)}</span>
                            </div>
                            ${contact.email ? `
                            <div class="contact-field">
                                <i class="fas fa-envelope"></i>
                                <span>${escapeHtml(contact.email)}</span>
                            </div>
                            ` : ''}
                        </div>
                        ${contact.notes ? `
                        <div class="contact-notes">
                            <i class="fas fa-sticky-note"></i>
                            ${escapeHtml(contact.notes)}
                        </div>
                        ` : ''}
                    </div>
                </div>
                <div class="contact-actions">
                    <button class="btn-icon ${contact.favorite ? 'active' : ''}" 
                            data-action="favorite" 
                            data-id="${contact.id}"
                            aria-label="${contact.favorite ? 'Remove from favorites' : 'Add to favorites'}">
                        <i class="fas fa-star"></i>
                    </button>
                    <button class="btn-icon" 
                            data-action="edit" 
                            data-id="${contact.id}"
                            aria-label="Edit contact">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn-icon" 
                            data-action="delete" 
                            data-id="${contact.id}"
                            aria-label="Delete contact">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
            <div class="contact-footer">
                <div class="contact-updated">
                    Updated ${updatedDate}
                </div>
            </div>
        `;
        
        // Add event listeners to action buttons
        div.querySelectorAll('[data-action]').forEach(button => {
            const action = button.getAttribute('data-action');
            const id = button.getAttribute('data-id');
            
            button.addEventListener('click', () => {
                switch (action) {
                    case 'favorite':
                        toggleFavorite(id);
                        break;
                    case 'edit':
                        openEditModal(id);
                        break;
                    case 'delete':
                        deleteContact(id);
                        break;
                }
            });
        });
        
        return div;
    }
    
    // Toggle favorite status
    function toggleFavorite(id) {
        const contactIndex = contacts.findIndex(c => c.id === id);
        if (contactIndex === -1) return;
        
        contacts[contactIndex].favorite = !contacts[contactIndex].favorite;
        contacts[contactIndex].updated = new Date().toISOString();
        
        saveContacts();
        renderContacts();
        updateStats();
        
        const contact = contacts[contactIndex];
        showToast(
            contact.favorite ? `"${contact.name}" added to favorites` : `"${contact.name}" removed from favorites`,
            'success'
        );
    }
    
    // Open edit modal with contact data
    function openEditModal(id) {
        const contact = contacts.find(c => c.id === id);
        if (!contact || !elements.editModal) return;
        
        editContactId = id;
        
        // Populate form
        if (elements.editIdInput) elements.editIdInput.value = contact.id;
        if (elements.editNameInput) elements.editNameInput.value = contact.name;
        if (elements.editPhoneInput) elements.editPhoneInput.value = contact.phone;
        if (elements.editEmailInput) elements.editEmailInput.value = contact.email || '';
        if (elements.editAvatarInput) elements.editAvatarInput.value = contact.avatar || '';
        if (elements.editNotesInput) elements.editNotesInput.value = contact.notes || '';
        if (elements.editFavoriteInput) elements.editFavoriteInput.checked = contact.favorite;
        
        // Show modal
        elements.editModal.classList.add('show');
        if (elements.editNameInput) elements.editNameInput.focus();
        
        // Prevent background scrolling
        document.body.style.overflow = 'hidden';
    }
    
    // Close edit modal
    function closeEditModal() {
        if (!elements.editModal) return;
        
        elements.editModal.classList.remove('show');
        editContactId = null;
        
        if (elements.editContactForm) {
            elements.editContactForm.reset();
        }
        
        // Restore background scrolling
        document.body.style.overflow = '';
    }
    
    // Delete contact with confirmation
    async function deleteContact(id) {
        const contact = contacts.find(c => c.id === id);
        if (!contact) return;
        if (confirm(`Are you sure you want to delete "${contact.name}"? This action cannot be undone.`)) {
            // Try server delete
            try {
                await apiRequest('DELETE', `/contacts/${id}`);
            } catch (err) {
                console.info('Delete: server unavailable, deleting locally');
            }

            const contactIndex = contacts.findIndex(c => c.id === id);
            contacts.splice(contactIndex, 1);

            saveContacts();
            renderContacts();
            updateStats();
            toggleEmptyState();

            showToast(`Contact "${contact.name}" deleted`, 'success');
        }
    }
    
    // Update stats counters
    function updateStats() {
        if (!elements.totalContacts || !elements.favoriteContacts) return;
        
        const total = contacts.length;
        const favorites = contacts.filter(c => c.favorite).length;
        
        elements.totalContacts.textContent = `${total} contact${total !== 1 ? 's' : ''}`;
        elements.favoriteContacts.textContent = `${favorites} favorite${favorites !== 1 ? 's' : ''}`;
    }
    
    // Show/hide empty state
    function toggleEmptyState() {
        if (!elements.emptyState || !elements.contactListSection) return;
        
        const filteredContacts = getFilteredAndSortedContacts();
        
        if (filteredContacts.length === 0) {
            if (searchTerm) {
                elements.emptyState.innerHTML = `
                    <div class="empty-state-icon">
                        <i class="fas fa-search"></i>
                    </div>
                    <h3>No matching contacts</h3>
                    <p>No contacts found for "${escapeHtml(searchTerm)}". Try a different search term.</p>
                    <button class="btn btn-secondary" id="clear-search-btn">
                        <i class="fas fa-times"></i>
                        Clear Search
                    </button>
                `;
                
                // Add event listener to clear search button
                setTimeout(() => {
                    const clearSearchBtn = document.getElementById('clear-search-btn');
                    if (clearSearchBtn) {
                        clearSearchBtn.addEventListener('click', () => {
                            if (elements.searchInput) {
                                elements.searchInput.value = '';
                            }
                            searchTerm = '';
                            renderContacts();
                        });
                    }
                }, 0);
                
                elements.emptyState.style.display = 'block';
            } else {
                elements.emptyState.style.display = 'block';
            }
            elements.contactListSection.style.display = 'none';
        } else {
            elements.emptyState.style.display = 'none';
            elements.contactListSection.style.display = 'block';
        }
    }
    
    // Show export options
    function showExportOptions() {
        if (contacts.length === 0) {
            showToast('No contacts to export', 'warning');
            return;
        }
        
        // Create a simple dropdown
        const exportMenu = document.createElement('div');
        exportMenu.className = 'toast';
        exportMenu.style.position = 'absolute';
        exportMenu.style.right = '0';
        exportMenu.style.top = '100%';
        exportMenu.style.marginTop = '0.5rem';
        exportMenu.style.zIndex = '1000';
        exportMenu.innerHTML = `
            <div style="display: flex; flex-direction: column; gap: 0.5rem; min-width: 150px;">
                <button class="btn btn-secondary" id="export-json-btn" style="justify-content: flex-start;">
                    <i class="fas fa-file-code"></i> Export as JSON
                </button>
                <button class="btn btn-secondary" id="export-vcard-btn" style="justify-content: flex-start;">
                    <i class="fas fa-address-card"></i> Export as vCard
                </button>
            </div>
        `;
        
        // Position near export button
        if (elements.exportBtn) {
            const exportBtnRect = elements.exportBtn.getBoundingClientRect();
            exportMenu.style.position = 'fixed';
            exportMenu.style.top = `${exportBtnRect.bottom + window.scrollY}px`;
            exportMenu.style.right = `${window.innerWidth - exportBtnRect.right}px`;
        }
        
        document.body.appendChild(exportMenu);
        
        // Add event listeners
        const jsonBtn = document.getElementById('export-json-btn');
        const vcardBtn = document.getElementById('export-vcard-btn');
        
        if (jsonBtn) {
            jsonBtn.addEventListener('click', () => {
                exportContacts('json');
                if (exportMenu.parentNode) {
                    exportMenu.parentNode.removeChild(exportMenu);
                }
            });
        }
        
        if (vcardBtn) {
            vcardBtn.addEventListener('click', () => {
                exportContacts('vcard');
                if (exportMenu.parentNode) {
                    exportMenu.parentNode.removeChild(exportMenu);
                }
            });
        }
        
        // Close menu on click outside
        const closeMenu = (e) => {
            if (!exportMenu.contains(e.target) && e.target !== elements.exportBtn) {
                if (exportMenu.parentNode) {
                    exportMenu.parentNode.removeChild(exportMenu);
                }
                document.removeEventListener('click', closeMenu);
            }
        };
        
        setTimeout(() => {
            document.addEventListener('click', closeMenu);
        }, 0);
    }
    
    // Export contacts to file
    function exportContacts(format) {
        if (contacts.length === 0) return;
        
        let content, filename, mimeType;
        
        if (format === 'json') {
            const data = {
                version: '1.0',
                exported: new Date().toISOString(),
                count: contacts.length,
                contacts: contacts
            };
            content = JSON.stringify(data, null, 2);
            filename = `contacts-backup-${new Date().toISOString().split('T')[0]}.json`;
            mimeType = 'application/json';
        } else if (format === 'vcard') {
            // Generate vCard for each contact
            const vcards = contacts.map(contact => {
                const vcard = [
                    'BEGIN:VCARD',
                    'VERSION:3.0',
                    `FN:${contact.name}`,
                    `TEL;TYPE=CELL:${contact.phone}`,
                ];
                
                if (contact.email) {
                    vcard.push(`EMAIL:${contact.email}`);
                }
                
                if (contact.notes) {
                    vcard.push(`NOTE:${contact.notes.replace(/\n/g, '\\n')}`);
                }
                
                vcard.push('END:VCARD');
                return vcard.join('\n');
            });
            
            content = vcards.join('\n\n');
            filename = `contacts-${new Date().toISOString().split('T')[0]}.vcf`;
            mimeType = 'text/vcard';
        } else {
            return;
        }
        
        // Create download link
        const blob = new Blob([content], { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        
        // Clean up
        setTimeout(() => {
            if (a.parentNode) {
                a.parentNode.removeChild(a);
            }
            URL.revokeObjectURL(url);
        }, 100);
        
        showToast(`Exported ${contacts.length} contacts as ${format.toUpperCase()}`, 'success');
    }
    
    // Handle file import
    function handleFileImport(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = function(event) {
            try {
                const data = JSON.parse(event.target.result);
                
                // Validate imported data
                if (!data.contacts || !Array.isArray(data.contacts)) {
                    throw new Error('Invalid file format: contacts array not found');
                }
                
                // Validate each contact
                const validContacts = data.contacts.filter(contact => {
                    return contact && 
                           typeof contact.name === 'string' && 
                           typeof contact.phone === 'string' &&
                           contact.name.trim() !== '' &&
                           contact.phone.trim() !== '';
                });
                
                if (validContacts.length === 0) {
                    throw new Error('No valid contacts found in file');
                }
                
                // Merge with existing contacts
                const existingIds = new Set(contacts.map(c => c.id));
                let duplicates = 0;
                let added = 0;
                
                validContacts.forEach(contact => {
                    // Generate new ID if missing or duplicate
                    if (!contact.id || existingIds.has(contact.id)) {
                        contact.id = generateId();
                    }
                    existingIds.add(contact.id);
                    
                    // Normalize phone
                    contact.phone = normalizePhoneNumber(contact.phone);
                    
                    // Check if duplicate exists by phone
                    const phoneDuplicate = contacts.find(c => 
                        normalizePhoneNumber(c.phone) === contact.phone
                    );
                    
                    if (phoneDuplicate) {
                        duplicates++;
                    } else {
                        // Set timestamps
                        const now = new Date().toISOString();
                        contact.created = contact.created || now;
                        contact.updated = now;
                        contact.favorite = Boolean(contact.favorite);
                        
                        contacts.push(contact);
                        added++;
                    }
                });
                
                // Save and update UI
                saveContacts();
                renderContacts();
                updateStats();
                toggleEmptyState();
                
                // Show import results
                let message = `Imported ${added} contacts`;
                if (duplicates > 0) {
                    message += ` (${duplicates} duplicates skipped)`;
                }

                showToast(message, 'success');
                
            } catch (error) {
                console.error('Import error:', error);
                showToast(`Import failed: ${error.message}`, 'error');
            }
        };
        
        reader.onerror = function() {
            showToast('Error reading file', 'error');
        };
        
        reader.readAsText(file);
        
        // Reset file input
        e.target.value = '';
    }
    
    // Add sample data for testing
    function addSampleData() {
        const sampleContacts = [
            {
                name: 'Alex Johnson',
                phone: '+15551234567',
                email: 'alex.johnson@example.com',
                avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80',
                notes: 'Project manager at TechCorp',
                favorite: true
            },
            {
                name: 'Maria Garcia',
                phone: '+15552345678',
                email: 'maria.garcia@example.com',
                avatar: 'https://images.unsplash.com/photo-1494790108755-2616b612b786?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80',
                notes: 'Marketing director',
                favorite: false
            },
            {
                name: 'David Chen',
                phone: '+15553456789',
                email: 'david.chen@example.com',
                avatar: '',
                notes: 'Software engineer, specializes in React',
                favorite: true
            },
            {
                name: 'Sarah Williams',
                phone: '+15554567890',
                email: 'sarah.williams@example.com',
                avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?ixlib=rb-4.0.3&auto=format&fit=crop&w=200&q=80',
                notes: 'HR manager, contact for recruitment',
                favorite: false
            },
            {
                name: 'James Miller',
                phone: '+15555678901',
                email: 'james.miller@example.com',
                avatar: '',
                notes: 'Finance department, budget approvals',
                favorite: false
            }
        ];
        
        const now = new Date().toISOString();
        let added = 0;
        
        sampleContacts.forEach(sample => {
            // Check for duplicates
            const duplicates = checkForDuplicates(sample);
            if (duplicates.length === 0) {
                contacts.push({
                    id: generateId(),
                    name: sample.name,
                    phone: normalizePhoneNumber(sample.phone),
                    email: sample.email,
                    avatar: sample.avatar,
                    notes: sample.notes,
                    favorite: sample.favorite,
                    created: now,
                    updated: now
                });
                added++;
            }
        });
        
        if (added > 0) {
            saveContacts();
            renderContacts();
            updateStats();
            toggleEmptyState();
            showToast(`Added ${added} sample contacts`, 'success');
        } else {
            showToast('Sample contacts already exist', 'info');
        }
    }
    
    // Show toast notification
    function showToast(message, type = 'info') {
        if (!elements.toastContainer) return;
        
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.setAttribute('role', 'alert');
        toast.setAttribute('aria-live', 'assertive');
        toast.setAttribute('aria-atomic', 'true');
        
        const icons = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };
        
        toast.innerHTML = `
            <div class="toast-content">
                <div class="toast-title">
                    <i class="fas ${icons[type] || icons.info}"></i>
                    ${type.charAt(0).toUpperCase() + type.slice(1)}
                </div>
                <div class="toast-message">${escapeHtml(message)}</div>
            </div>
            <button class="toast-close" aria-label="Close notification">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        elements.toastContainer.appendChild(toast);
        
        // Animate in
        setTimeout(() => {
            toast.classList.add('show');
        }, 10);
        
        // Remove toast after delay
        const removeToast = () => {
            toast.classList.remove('show');
            setTimeout(() => {
                if (toast.parentNode === elements.toastContainer) {
                    elements.toastContainer.removeChild(toast);
                }
            }, 300);
        };
        
        // Auto-remove after 5 seconds
        const autoRemove = setTimeout(removeToast, 5000);
        
        // Close button
        const closeBtn = toast.querySelector('.toast-close');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                clearTimeout(autoRemove);
                removeToast();
            });
        }
        
        // Pause auto-remove on hover
        toast.addEventListener('mouseenter', () => {
            clearTimeout(autoRemove);
        });
        
        toast.addEventListener('mouseleave', () => {
            setTimeout(removeToast, 5000);
        });
    }
    
    function scrollToAddForm() {
        const addForm = elements.contactForm || document.getElementById('contact-form');
        if (addForm) {
            addForm.scrollIntoView({ behavior: 'smooth' });
            if (elements.nameInput) elements.nameInput.focus();
        }
    }
    
    function showLearnMore() {
        showToast('Data is stored locally in your browser. Use Export to create backups.', 'info');
    }
    
    // Initialize the app when DOM is loaded
    document.addEventListener('DOMContentLoaded', init);
    
})();