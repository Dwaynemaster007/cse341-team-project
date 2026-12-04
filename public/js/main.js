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

const hookTripsCatalog = async () => {
    const listEl = document.getElementById('trips-list');
    const templateEl = document.getElementById('trip-card-template');
    const loadingEl = document.getElementById('trips-loading');
    const errorEl = document.getElementById('trips-error');
    const emptyEl = document.getElementById('trips-empty');
    const regionSelect = document.getElementById('region-filter');
    const seasonSelect = document.getElementById('season-filter');

    if (!listEl || !templateEl) {
        return;
    }

    try {
        const response = await fetch('/api/trips');

        if (!response.ok) {
            throw new Error(`Failed to load trips (${response.status})`);
        }

        const trips = await response.json();

        // Populate the region and season filters.
        const regions = [...new Set(trips.map((trip) => trip.region))].sort();
        const seasons = [...new Set(trips.map((trip) => trip.bestSeason))].sort();

        regions.forEach((region) => {
            const option = document.createElement('option');
            option.value = region;
            option.textContent = region.charAt(0).toUpperCase() + region.slice(1);
            regionSelect.appendChild(option);
        });

        seasons.forEach((season) => {
            const option = document.createElement('option');
            option.value = season;
            option.textContent = season.charAt(0).toUpperCase() + season.slice(1);
            seasonSelect.appendChild(option);
        });

        // Restore filters from the URL if they were previously selected.
        const params = new URLSearchParams(window.location.search);

        if (regions.includes(params.get('region'))) {
            regionSelect.value = params.get('region');
        }

        if (seasons.includes(params.get('season'))) {
            seasonSelect.value = params.get('season');
        }

        const renderTrips = () => {
            const selectedRegion = regionSelect.value;
            const selectedSeason = seasonSelect.value;

            const filteredTrips = trips.filter((trip) => {
                const matchesRegion =
                    selectedRegion === 'all' || trip.region === selectedRegion;

                const matchesSeason =
                    selectedSeason === 'all' || trip.bestSeason === selectedSeason;

                return matchesRegion && matchesSeason;
            });

            const fragment = document.createDocumentFragment();

            filteredTrips.forEach((trip) => {
                const card = templateEl.content.cloneNode(true);

                const cardEl = card.querySelector('.route-card');
                cardEl.classList.add(trip.region);

                card.querySelector('[data-field="name"]').textContent = trip.name;
                card.querySelector('[data-field="region"]').textContent = trip.region;
                card.querySelector('[data-field="start-station"]').textContent =
                    trip.startStation;
                card.querySelector('[data-field="end-station"]').textContent =
                    trip.endStation;
                card.querySelector('[data-field="duration"]').textContent =
                    trip.duration;
                card.querySelector('[data-field="distance"]').textContent =
                    trip.distance;

                const seasonEl = card.querySelector('[data-field="season"]');
                seasonEl.textContent = `Best in ${trip.bestSeason}`;
                seasonEl.classList.add(`season-${trip.bestSeason}`);

                card.querySelector('[data-field="description"]').textContent =
                    trip.description;

                const highlightsEl = card.querySelector('[data-field="highlights"]');

                trip.highlights.forEach((highlight) => {
                    const tag = document.createElement('span');
                    tag.classList.add('highlight-tag');
                    tag.textContent = highlight;
                    highlightsEl.appendChild(tag);
                });

                const detailsLink = card.querySelector('[data-field="details-link"]');
                detailsLink.href = `/trips/${encodeURIComponent(trip.id)}`;

                fragment.appendChild(card);
            });

            listEl.replaceChildren(fragment);

            if (emptyEl) {
                emptyEl.hidden = filteredTrips.length > 0;
            }
        };

        // Update the list when a filter changes.
        regionSelect.addEventListener('change', renderTrips);
        seasonSelect.addEventListener('change', renderTrips);

        renderTrips();

        if (loadingEl) {
            loadingEl.hidden = true;
        }
    } catch (error) {
        console.error('Error loading trips:', error);

        if (loadingEl) {
            loadingEl.hidden = true;
        }

        if (errorEl) {
            errorEl.hidden = false;
            errorEl.textContent =
                'Unable to load trips right now. Please try again in a moment.';
        }
    }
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

            fragment.appendChild(card);
        });

        listEl.replaceChildren(fragment);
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
    const currentUserId = root.dataset.currentUserId;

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
        emptyEl.hidden = users.length > 0;
        tableWrap.hidden = users.length === 0;
    };

    const loadUsers = async () => {
        loadingEl.hidden = false;
        tableWrap.hidden = true;
        emptyEl.hidden = true;
        setMessage(errorEl, '');
        setMessage(successEl, '');

        try {
            const response = await fetch('/api/users');
            const payload = await readPayload(response);
            if (!response.ok) throw new Error(payload.message || 'Unable to load users.');
            if (!Array.isArray(payload.users)) throw new Error('The server returned an invalid user list.');
            renderUsers(payload.users);
            return true;
        } catch (error) {
            setMessage(errorEl, error.message || 'Unable to load users. Please try again.');
            return false;
        } finally {
            loadingEl.hidden = true;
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
                    headers: { 'Content-Type': 'application/json' },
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
                    method: 'DELETE'
                });
                const payload = await readPayload(response);
                if (!response.ok) throw new Error(payload.message || 'Unable to delete user.');
                if (await loadUsers()) setMessage(successEl, 'User deleted successfully.');
            } catch (error) {
                setMessage(errorEl, error.message || 'Unable to delete user. Please try again.');
            }
        }
    });

    loadUsers();
};

document.addEventListener('DOMContentLoaded', () => {
    hookTrainsCatalog();
    hookStationInfo();
    hookTripsCatalog();
    hookBookingsCatalog();
    hookUsersAdmin();
});
