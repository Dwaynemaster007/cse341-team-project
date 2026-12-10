// Reads the session's CSRF token from the page header so write requests pass the CSRF check.
const csrfHeaders = () => ({
    'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]')?.content || ''
});

const hookRegionSorter = () => {
    const regionSelect = document.getElementById('region-filter');
    if (regionSelect) {
        regionSelect.addEventListener('change', () => {
            const selectedRegion = regionSelect.value;
            const url = new URL(window.location.href);

            if (selectedRegion && selectedRegion !== 'all') {
                url.searchParams.set('region', selectedRegion);
            } else {
                url.searchParams.delete('region');
            }

            window.location.href = url.toString();
        });
    }
};

const hookSeasonSorter = () => {
    const seasonSelect = document.getElementById('season-filter');
    if (seasonSelect) {
        seasonSelect.addEventListener('change', () => {
            const selectedSeason = seasonSelect.value;
            const url = new URL(window.location.href);

            if (selectedSeason && selectedSeason !== 'all') {
                url.searchParams.set('season', selectedSeason);
            } else {
                url.searchParams.delete('season');
            }

            window.location.href = url.toString();
        });
    }
};

const hookTrainsCatalog = () => {
    const listEl = document.getElementById('trains-list');
    const templateEl = document.getElementById('train-card-template');
    const loadingEl = document.getElementById('trains-loading');
    const errorEl = document.getElementById('trains-error');

    const paginationEl = document.getElementById('trains-pagination');
    const pageInfoEl = document.getElementById('trains-page-info');
    const currentPageEl = document.getElementById('trains-current-page');
    const previousButton = document.getElementById('trains-previous');
    const nextButton = document.getElementById('trains-next');
    const pageSizeSelect = document.getElementById('trains-page-size');
    const searchInput = document.getElementById('trains-search');
    const typeSelect = document.getElementById('trains-type');
    const powerSelect = document.getElementById('trains-power');
    const sortSelect = document.getElementById('trains-sort');
    const sortOrderSelect = document.getElementById('trains-sort-order');
    const resetFiltersButton = document.getElementById('trains-reset-filters');

    if (!listEl || !templateEl) return;

    let currentPage = 1;
    let pageSize = 10;

    const renderTrains = (trains) => {
        const fragment = document.createDocumentFragment();

        trains.forEach((train) => {
            const card = templateEl.content.cloneNode(true);
            const imageEl = card.querySelector('[data-field="image"]');

            imageEl.src = train.imageUrl || '';
            imageEl.alt = train.imageAlt || `${train.name} train`;

            card.querySelector('[data-field="name"]').textContent = train.name || '';
            card.querySelector('[data-field="operator"]').textContent = train.operator || '';
            card.querySelector('[data-field="type"]').textContent = train.type || '';
            card.querySelector('[data-field="speed"]').textContent = `${train.maxSpeedKmh ?? 'N/A'} km/h`;
            card.querySelector('[data-field="seats"]').textContent = `${train.capacity ?? 'N/A'} seats`;
            card.querySelector('[data-field="power"]').textContent = train.powerSource || '';
            card.querySelector('[data-field="description"]').textContent = train.description || '';
            card.querySelector('[data-field="best-for"]').textContent = train.bestFor || '';

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
    };

    const loadTrains = async () => {
        if (loadingEl) {
            loadingEl.hidden = false;
            loadingEl.textContent = 'Loading trains...';
        }

        if (errorEl) {
            errorEl.hidden = true;
        }

        if (paginationEl) {
            paginationEl.hidden = true;
        }

        try {
            const params = new URLSearchParams({
                page: currentPage,
                limit: pageSize,
                q: searchInput?.value.trim() || '',
                type: typeSelect?.value || '',
                powerSource: powerSelect?.value || '',
                sortBy: sortSelect?.value || 'name',
                sortOrder: sortOrderSelect?.value || 'asc'
            });

            const response = await fetch(`/api/trains?${params.toString()}`);

            if (!response.ok) {
                throw new Error(`Failed to load trains (${response.status})`);
            }

            const payload = await response.json();
            const trains = payload.trains || [];
            const pagination = payload.pagination;

            renderTrains(trains);

            if (loadingEl) {
                loadingEl.hidden = true;
            }

            if (paginationEl && pagination) {
                paginationEl.hidden = false;

                const { currentPage: page, totalPages, totalItems } = pagination;

                pageInfoEl.textContent = `Showing ${trains.length} of ${totalItems} trains`;
                currentPageEl.textContent = `Page ${page} of ${totalPages}`;

                previousButton.disabled = page <= 1;
                nextButton.disabled = page >= totalPages;
            }

            if (trains.length === 0 && loadingEl) {
                loadingEl.hidden = false;
                loadingEl.textContent = 'No trains are available.';
            }
        } catch (error) {
            console.error('Error loading trains:', error);

            if (loadingEl) {
                loadingEl.hidden = true;
            }

            if (errorEl) {
                errorEl.hidden = false;
                errorEl.textContent = 'Unable to load trains right now. Please try again in a moment.';
            }
        }
    };

    if (previousButton) {
        previousButton.addEventListener('click', () => {
            if (currentPage > 1) {
                currentPage -= 1;
                loadTrains();
            }
        });
    }

    if (nextButton) {
        nextButton.addEventListener('click', () => {
            currentPage += 1;
            loadTrains();
        });
    }

    if (pageSizeSelect) {
        pageSizeSelect.addEventListener('change', () => {
            pageSize = Number(pageSizeSelect.value);
            currentPage = 1;
            loadTrains();
        });
    }

    // Reload trains when search or filters change.
    const filterControls = [
        searchInput,
        typeSelect,
        powerSelect,
        sortSelect,
        sortOrderSelect
    ];

    filterControls.forEach((control) => {
        if (!control) return;

        control.addEventListener(
            control === searchInput ? 'input' : 'change',
            () => {
                currentPage = 1;
                loadTrains();
            }
        );
    });

    // Reset all filters to their default values.
    if (resetFiltersButton) {
        resetFiltersButton.addEventListener('click', () => {
            if (searchInput) searchInput.value = '';
            if (typeSelect) typeSelect.value = '';
            if (powerSelect) powerSelect.value = '';
            if (sortSelect) sortSelect.value = 'name';
            if (sortOrderSelect) sortOrderSelect.value = 'asc';

            currentPage = 1;
            loadTrains();
        });
    }

    loadTrains();
};

const hookStationInfo = () => {
    const buttons = document.querySelectorAll('.station-info-btn');
    const panel = document.getElementById('station-info');
    const content = document.getElementById('station-info-content');
    const closeButton = document.getElementById('close-station-info');

    if (!buttons.length || !panel || !content || !closeButton) return;

    buttons.forEach((button) => {
        button.addEventListener('click', async () => {
            const stationId = button.dataset.stationId;

            panel.hidden = false;
            content.textContent = 'Loading station information...';

            try {
                const response = await fetch(
                    `/api/stations/${encodeURIComponent(stationId)}`
                );

                if (!response.ok) {
                    throw new Error('Unable to fetch station information.');
                }

                const station = await response.json();

                const heading = document.createElement('h3');
                heading.textContent = station.name;

                const location = document.createElement('p');
                location.textContent =
                    `${station.prefecture}, ${station.region}`;

                const description = document.createElement('p');
                description.textContent = station.description;

                const facilitiesHeading = document.createElement('h4');
                facilitiesHeading.textContent = 'Facilities';

                const facilitiesList = document.createElement('ul');

                station.facilities.forEach((facility) => {
                    const item = document.createElement('li');
                    item.textContent = facility;
                    facilitiesList.appendChild(item);
                });

                content.replaceChildren(
                    heading,
                    location,
                    description,
                    facilitiesHeading,
                    facilitiesList
                );
            } catch (error) {
                content.textContent =
                    'Unable to load station information. Please try again.';
            }
        });
    });

    closeButton.addEventListener('click', () => {
        panel.hidden = true;
        content.replaceChildren();
    });
};

const hookBookingsCatalog = async () => {
    const listEl = document.getElementById('bookings-list');
    const templateEl = document.getElementById('booking-card-template');

    if (!listEl || !templateEl) return;

    try {
        const response = await fetch('/api/bookings');

        if (!response.ok) {
            throw new Error(`Failed to load bookings (${response.status})`);
        }

        const bookings = await response.json();

        const fragment = document.createDocumentFragment();

        bookings.forEach((booking) => {
            const card = templateEl.content.cloneNode(true);

            card.querySelector('[data-field="id"]').textContent = booking.id;
            card.querySelector('[data-field="tripId"]').textContent = booking.tripId;
            card.querySelector('[data-field="scheduleId"]').textContent = booking.scheduleId;
            card.querySelector('[data-field="ticketClass"]').textContent = booking.ticketClass;
            card.querySelector('[data-field="selectedDay"]').textContent = booking.selectedDay;
            card.querySelector('[data-field="createdAt"]').textContent = booking.createdAt;

            const passengersList = card.querySelector('[data-field="passengers"]');

            booking.passengers.forEach((passenger) => {
                const li = document.createElement('li');
                li.textContent = `${passenger.firstName} ${passenger.lastName}`;
                passengersList.appendChild(li);
            });

            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.textContent = 'Edit';
            card.firstElementChild.appendChild(editButton);

            editButton.addEventListener('click', async () => {
                const bookingCard = editButton.parentElement;
                if (bookingCard.querySelector('.booking-edit-form')) return;
                const errorEl = document.getElementById('bookings-error');
                errorEl.hidden = true;
                editButton.disabled = true;

                let trips, schedules, ticketClasses;
                try {
                    [trips, schedules, ticketClasses] = await Promise.all(
                        ['/api/trips', '/api/bookings/schedules', '/api/ticket-classes']
                            .map(async (url) => {
                                const response = await fetch(url);
                                if (!response.ok) throw new Error(`Could not load ${url}`);
                                return response.json();
                            })
                    );
                } catch {
                    errorEl.textContent = 'Could not load booking options. Please try again.';
                    errorEl.hidden = false;
                    return;
                } finally {
                    editButton.disabled = false;
                }

                const editForm = document.createElement('form');
                editForm.className = 'booking-edit-form';
                const editDialog = document.createElement('dialog');
                editDialog.className = 'booking-edit-dialog';
                editDialog.setAttribute('aria-label', 'Edit booking');

                const heading = document.createElement('h2');
                heading.textContent = 'Edit booking';
                editDialog.append(heading, editForm);

                const addSelect = (name, labelText) => {
                    const label = document.createElement('label');
                    label.textContent = labelText + ' ';
                    const select = document.createElement('select');
                    select.name = name;
                    select.required = true;
                    label.appendChild(select);
                    editForm.appendChild(label);
                    return select;
                };

                const tripSelect = addSelect('tripId', 'Trip');
                const scheduleSelect = addSelect('scheduleId', 'Schedule');
                const daySelect = addSelect('selectedDay', 'Selected day');
                const ticketClassSelect = addSelect('ticketClass', 'Ticket class');

                const setOptions = (select, options, value) => {
                    select.replaceChildren(new Option('Choose an option', ''));
                    for (const [id, label] of options) {
                        select.add(new Option(label, id));
                    }
                    select.value = value;
                    if (select.selectedIndex === -1) select.value = '';
                };

                const setSchedules = (value) => {
                    const options = schedules
                        .filter((schedule) => schedule.tripId === tripSelect.value)
                        .map((schedule) => [schedule.id, `${schedule.departureTime} (schedule ${schedule.id})`]);
                    setOptions(scheduleSelect, options, value);
                };
                const setDays = (value) => {
                    const schedule = schedules.find(({ id }) => String(id) === scheduleSelect.value);
                    setOptions(daySelect, (schedule?.daysOfWeek ?? []).map((day) => [day, day]), value);
                };
                const setClasses = (value) => {
                    const options = ticketClasses
                        .filter(({ availableDays }) => availableDays?.includes(daySelect.value))
                        .map((ticketClass) => [ticketClass.class, ticketClass.name]);
                    setOptions(ticketClassSelect, options, value);
                };

                setOptions(tripSelect, trips.map((trip) => [trip.id, trip.name]), booking.tripId);
                setSchedules(booking.scheduleId);
                setDays(booking.selectedDay);
                setClasses(booking.ticketClass);

                tripSelect.addEventListener('change', () => {
                    setSchedules(scheduleSelect.value);
                    setDays(daySelect.value);
                    setClasses(ticketClassSelect.value);
                });
                scheduleSelect.addEventListener('change', () => {
                    setDays(daySelect.value);
                    setClasses(ticketClassSelect.value);
                });
                daySelect.addEventListener('change', () => setClasses(ticketClassSelect.value));

                const saveButton = document.createElement('button');
                saveButton.type = 'submit';
                saveButton.textContent = 'Save';

                const cancelButton = document.createElement('button');
                cancelButton.type = 'button';
                cancelButton.textContent = 'Cancel';
                cancelButton.addEventListener('click', () => editDialog.close());

                const actions = document.createElement('div');
                actions.className = 'booking-edit-actions';
                actions.append(saveButton, cancelButton);
                editForm.appendChild(actions);

                editDialog.addEventListener('close', () => editDialog.remove());
                editDialog.addEventListener('cancel', (event) => {
                    if (saveButton.disabled) event.preventDefault();
                });

                const saveMessage = document.createElement('p');
                saveMessage.setAttribute('role', 'status');
                editForm.appendChild(saveMessage);

                editForm.addEventListener('submit', async (event) => {
                    event.preventDefault();
                    if (saveButton.disabled || !ticketClassSelect.value) return;
                    saveButton.disabled = true;
                    cancelButton.disabled = true;
                    saveMessage.textContent = '';

                    try {
                        const id = encodeURIComponent(booking.id);
                        const response = await fetch(`/api/bookings/${id}`, {
                            method: 'PUT',
                            headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
                            body: JSON.stringify(Object.fromEntries(new FormData(editForm)))
                        });

                        if (!response.ok) {
                            const error = await response.json();
                            saveMessage.textContent = error.message || 'Could not save the booking.';
                            return;
                        }

                        editDialog.close();
                        await hookBookingsCatalog();
                    } catch {
                        saveMessage.textContent = 'Could not save the booking.';
                    } finally {
                        saveButton.disabled = false;
                        cancelButton.disabled = false;
                    }
                });

                bookingCard.appendChild(editDialog);
                editDialog.showModal();
            });

            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.textContent = 'Delete';
            deleteButton.className = 'booking-delete-button';
            card.firstElementChild.appendChild(deleteButton);

            deleteButton.addEventListener('click', async () => {
                if (!window.confirm(`Delete booking ${booking.id}?`)) return;

                const errorEl = document.getElementById('bookings-error');
                errorEl.hidden = true;
                deleteButton.disabled = true;

                try {
                    const id = encodeURIComponent(booking.id);
                    const response = await fetch(`/api/bookings/${id}`, {
                        method: 'DELETE',
                        headers: csrfHeaders()
                    });

                    if (!response.ok) {
                        const error = await response.json();
                        throw new Error(error.message || 'Could not delete the booking.');
                    }

                    await hookBookingsCatalog();
                } catch (error) {
                    console.error('Error deleting booking:', error);
                    errorEl.textContent = 'Could not delete the booking. Please try again.';
                    errorEl.hidden = false;
                } finally {
                    deleteButton.disabled = false;
                }
            });

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
        document.getElementById('bookings-error').hidden = true;
        document.getElementById('bookings-loading').hidden = true;
        document.getElementById('bookings-empty').hidden = bookings.length > 0;

    } catch (error) {
        console.error('Error loading bookings:', error);

        document.getElementById('bookings-loading').hidden = true;

        const errorEl = document.getElementById('bookings-error');
        errorEl.textContent = 'Unable to load bookings. Please try again.';
        errorEl.hidden = false;
    }
};

const hookUsersAdmin = () => {
    const root = document.querySelector('.users-admin');
    const listEl = document.getElementById('users-list');
    if (!root || !listEl) return;

    const loadingEl = document.getElementById('users-loading');
    const successEl = document.getElementById('users-success');
    const errorEl = document.getElementById('users-error');
    const emptyEl = document.getElementById('users-empty');
    const tableWrap = document.getElementById('users-table-wrap');
    const paginationEl = document.getElementById('users-pagination');
    const prevButton = document.getElementById('users-prev');
    const nextButton = document.getElementById('users-next');
    const pageStatusEl = document.getElementById('users-page-status');
    const filterForm = document.getElementById('users-filters');
    const filterFields = document.getElementById('users-filter-fields');
    const searchInput = document.getElementById('users-search');
    const roleSelect = document.getElementById('users-role-filter');
    const currentUserId = root.dataset.currentUserId;
    let currentPage = 1;
    let activeKeyword = '';
    let activeRole = '';

    const setMessage = (element, message) => {
        element.textContent = message;
        element.hidden = !message;
    };

    const readPayload = async (response) => {
        try {
            return await response.json();
        } catch {
            throw new Error('The server returned an invalid response.');
        }
    };

    const makeInput = (type, name, value) => {
        const input = document.createElement('input');
        input.type = type;
        input.name = name;
        input.value = value;
        input.required = true;
        input.dataset.field = name;
        if (name === 'displayName') input.maxLength = 60;
        if (name === 'username') input.pattern = '[a-z0-9._-]{3,30}';
        return input;
    };

    const renderUsers = (users) => {
        const fragment = document.createDocumentFragment();
        users.forEach((user) => {
            const row = document.createElement('tr');
            row.dataset.userId = user.id;

            [
                ['displayName', user.displayName, 'text'],
                ['username', user.username, 'text'],
                ['email', user.email, 'email']
            ].forEach(([name, value, type]) => {
                const cell = document.createElement('td');
                cell.appendChild(makeInput(type, name, value));
                row.appendChild(cell);
            });

            const roleCell = document.createElement('td');
            const roleSelect = document.createElement('select');
            roleSelect.name = 'role';
            roleSelect.dataset.field = 'role';
            ['customer', 'admin'].forEach((role) => {
                const option = document.createElement('option');
                option.value = role;
                option.textContent = role;
                option.selected = user.role === role;
                if (user.id === currentUserId && role === 'customer') option.disabled = true;
                roleSelect.appendChild(option);
            });
            roleCell.appendChild(roleSelect);
            row.appendChild(roleCell);

            const actionsCell = document.createElement('td');
            actionsCell.className = 'users-admin__actions';
            const saveButton = document.createElement('button');
            saveButton.type = 'button';
            saveButton.dataset.action = 'save';
            saveButton.textContent = 'Save';
            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.dataset.action = 'delete';
            deleteButton.className = 'users-admin__delete';
            deleteButton.textContent = 'Delete';
            if (user.id === currentUserId) {
                deleteButton.disabled = true;
                deleteButton.title = 'You cannot delete your own administrator account.';
            }
            actionsCell.append(saveButton, deleteButton);
            row.appendChild(actionsCell);
            fragment.appendChild(row);
        });
        listEl.replaceChildren(fragment);
        emptyEl.textContent = activeKeyword || activeRole
            ? 'No users match your filters.'
            : 'No registered users were found.';
        emptyEl.hidden = users.length > 0;
        tableWrap.hidden = users.length === 0;
    };

    const loadUsers = async (page = currentPage) => {
        const previousWasDisabled = prevButton.disabled;
        const nextWasDisabled = nextButton.disabled;
        prevButton.disabled = true;
        nextButton.disabled = true;
        filterFields.disabled = true;
        loadingEl.hidden = false;
        tableWrap.hidden = true;
        emptyEl.hidden = true;
        setMessage(errorEl, '');
        setMessage(successEl, '');

        try {
            const params = new URLSearchParams({ page });
            if (activeKeyword) params.set('q', activeKeyword);
            if (activeRole) params.set('role', activeRole);
            const response = await fetch(`/api/users?${params}`);
            const payload = await readPayload(response);
            if (!response.ok) throw new Error(payload.message || 'Unable to load users.');
            if (!Array.isArray(payload.data)) throw new Error('The server returned an invalid user list.');

            const { pagination } = payload;
            if (pagination.totalPages > 0 && page > pagination.totalPages) {
                if (await loadUsers(pagination.totalPages)) return true;
                prevButton.disabled = previousWasDisabled;
                nextButton.disabled = nextWasDisabled;
                return false;
            }

            currentPage = pagination.totalPages === 0 ? 1 : pagination.page;
            pageStatusEl.textContent = `Page ${currentPage} of ${pagination.totalPages}`;
            prevButton.disabled = !pagination.hasPreviousPage;
            nextButton.disabled = !pagination.hasNextPage;
            paginationEl.hidden = pagination.totalPages === 0;
            renderUsers(payload.data);
            return true;
        } catch (error) {
            prevButton.disabled = previousWasDisabled;
            nextButton.disabled = nextWasDisabled;
            setMessage(errorEl, error.message || 'Unable to load users. Please try again.');
            return false;
        } finally {
            loadingEl.hidden = true;
            filterFields.disabled = false;
        }
    };

    listEl.addEventListener('click', async (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;

        const row = button.closest('tr');
        if (button.dataset.action === 'save') {
            const inputs = [...row.querySelectorAll('input')];
            const invalidInput = inputs.find((input) => !input.reportValidity());
            if (invalidInput) return;

            const body = Object.fromEntries(
                [...row.querySelectorAll('[data-field]')].map((field) => [field.dataset.field, field.value.trim()])
            );
            try {
                const response = await fetch(`/api/users/${encodeURIComponent(row.dataset.userId)}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
                    body: JSON.stringify(body)
                });
                const payload = await readPayload(response);
                if (!response.ok) throw new Error(payload.message || 'Unable to update user.');
                if (await loadUsers()) setMessage(successEl, 'User updated successfully.');
            } catch (error) {
                setMessage(errorEl, error.message || 'Unable to update user. Please try again.');
            }
            return;
        }

        if (button.dataset.action === 'delete' && window.confirm('Delete this user account? This cannot be undone.')) {
            try {
                const response = await fetch(`/api/users/${encodeURIComponent(row.dataset.userId)}`, {
                    method: 'DELETE',
                    headers: csrfHeaders()
                });
                const payload = await readPayload(response);
                if (!response.ok) throw new Error(payload.message || 'Unable to delete user.');
                if (await loadUsers()) setMessage(successEl, 'User deleted successfully.');
            } catch (error) {
                setMessage(errorEl, error.message || 'Unable to delete user. Please try again.');
            }
        }
    });

    const applyFilters = () => {
        activeKeyword = searchInput.value.trim();
        activeRole = roleSelect.value;
        loadUsers(1);
    };

    filterForm.addEventListener('submit', (event) => {
        event.preventDefault();
        applyFilters();
    });
    roleSelect.addEventListener('change', applyFilters);
    prevButton.addEventListener('click', () => loadUsers(currentPage - 1));
    nextButton.addEventListener('click', () => loadUsers(currentPage + 1));
    loadUsers();
};

document.addEventListener('DOMContentLoaded', () => {
    hookTrainsCatalog();
    hookStationInfo();
    hookBookingsCatalog();
    hookUsersAdmin();
});
