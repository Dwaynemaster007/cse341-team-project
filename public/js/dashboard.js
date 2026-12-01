
document.addEventListener('DOMContentLoaded', async () => {
    const message = document.getElementById('bookings-message');
    const container = document.getElementById('my-bookings');

    try {
        const response = await fetch('/api/my-bookings');

        if (!response.ok) {
            throw new Error('Unable to load bookings.');
        }

        const bookings = await response.json();

        message.textContent = bookings.length
            ? `Found ${bookings.length} booking(s).`
            : 'You do not have any bookings yet.';

        bookings.forEach((booking) => {
            const article = document.createElement('article');
            const heading = document.createElement('h3');
            const details = document.createElement('p');

            heading.textContent = `Booking: ${booking.id}`;
            details.textContent =
                `Trip: ${booking.tripId} | Ticket class: ${booking.ticketClass} | Travel day: ${booking.selectedDay}`;

            article.append(heading, details);
            container.appendChild(article);
        });
    } catch (error) {
        message.textContent = 'Unable to load your bookings. Please try again later.';
        console.error(error);
    }
});
