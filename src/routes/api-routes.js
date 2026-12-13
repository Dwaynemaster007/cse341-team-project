import { Router } from 'express';
import { trainsApi } from './trains.js';


import {
    getAllStations,
    getStationById,
} from '../controllers/stations.js';

import {
    getAllTrips,
    getTripById,
    updateTrip,
    deleteTrip
} from '../controllers/trips.js';

import {
    getAllBookings as bookingsApi,
    getBookingById,
    getMyBookings,
    updateBooking,
    deleteBooking,
    listBookingSchedules
} from '../controllers/bookings.js';

import {
    getAllTicketClasses,
    getTicketClassesForDay,
} from '../controllers/ticket-classes.js';

import {
    getSchedules,
    getSchedule,
    getTripSchedules
} from '../controllers/schedules.js';

import {
    requireApiLogin,
    requireApiRole
} from '../middleware/auth.js';

import {
    getUsersPage,
    getUserById,
    updateUser,
    deleteUser
} from '../controllers/users.js';

/**
 * Routes that expose JSON API endpoints.
 * Document every route with an @openapi comment directly above it;
 * Swagger at /api-docs is generated from this file when the app starts.
 * Each feature set adds its routes inside its own section below.
 */
const router = Router();

/**
 * @openapi
 * components:
 *   schemas:
 *     Message:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *     TicketClass:
 *       type: object
 *       properties:
 *         class:
 *           type: string
 *           example: standard
 *         name:
 *           type: string
 *           example: Standard Class
 *         pricePerKm:
 *           type: number
 *           example: 80
 *         availableDays:
 *           type: array
 *           items:
 *             type: string
 *             enum:
 *               - monday
 *               - tuesday
 *               - wednesday
 *               - thursday
 *               - friday
 *               - saturday
 *               - sunday
 *         amenities:
 *           type: array
 *           items:
 *             type: string
 *         description:
 *           type: string
 *     Pagination:
 *       type: object
 *       description: Describes which slice of the results was returned.
 *       properties:
 *         page:
 *           type: integer
 *           example: 1
 *         limit:
 *           type: integer
 *           example: 10
 *         totalItems:
 *           type: integer
 *           description: Number of records that match the query (not just this page)
 *           example: 14
 *         totalPages:
 *           type: integer
 *           example: 2
 *         hasNextPage:
 *           type: boolean
 *           example: true
 *         hasPreviousPage:
 *           type: boolean
 *           example: false
 *     ValidationError:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *           example: Invalid query parameters
 *         errors:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               field:
 *                 type: string
 *               message:
 *                 type: string
 *   parameters:
 *     PageParam:
 *       in: query
 *       name: page
 *       description: Page number to return (starts at 1)
 *       schema:
 *         type: integer
 *         minimum: 1
 *         default: 1
 *     LimitParam:
 *       in: query
 *       name: limit
 *       description: Number of records per page (maximum 50)
 *       schema:
 *         type: integer
 *         minimum: 1
 *         maximum: 50
 *         default: 10
 *     OrderParam:
 *       in: query
 *       name: order
 *       description: Sort direction
 *       schema:
 *         type: string
 *         enum: [asc, desc]
 *         default: asc
 *   responses:
 *     ServerError:
 *       description: Unexpected server or database error
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Message'
 *           example:
 *             message: Internal server error
 */

// ===== Trains (existing example) =====

/**
 * @openapi
 * /api/trains:
 *   get:
 *     summary: Get, search, filter, and sort paginated trains
 *     description: Returns trains in pages, with optional search, filtering, and sorting.
 *     tags:
 *       - Trains
 *     parameters:
 *       - in: query
 *         name: page
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number to retrieve.
 *       - in: query
 *         name: limit
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of trains per page.
 *       - in: query
 *         name: q
 *         required: false
 *         schema:
 *           type: string
 *           maxLength: 100
 *         description: Search train names and operators (case-insensitive).
 *       - in: query
 *         name: type
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - Limited Express
 *             - Diesel Limited Express
 *             - Steam Excursion
 *         description: Filter trains by train type.
 *       - in: query
 *         name: powerSource
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - Electric
 *             - Diesel
 *             - Steam
 *         description: Filter trains by power source.
 *       - in: query
 *         name: sortBy
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - name
 *             - maxSpeedKmh
 *             - capacity
 *           default: name
 *         description: Field used to sort the results.
 *       - in: query
 *         name: sortOrder
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - asc
 *             - desc
 *           default: asc
 *         description: Sort direction (ascending or descending).
 *     responses:
 *       200:
 *         description: Filtered and paginated trains returned successfully.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 trains:
 *                   type: array
 *                   items:
 *                     type: object
 *                 pagination:
 *                   type: object
 *                   properties:
 *                     currentPage:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalItems:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *             example:
 *               trains:
 *                 - id: series-e353
 *                   name: Series E353 Limited Express
 *                   operator: JR East
 *                   type: Limited Express
 *                   maxSpeedKmh: 130
 *                   capacity: 360
 *                   powerSource: Electric
 *               pagination:
 *                 currentPage: 1
 *                 limit: 10
 *                 totalItems: 24
 *                 totalPages: 3
 *       400:
 *         description: Invalid pagination, search, filter, or sorting parameters.
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/trains', trainsApi);

// ===== FS1: Trips API =====

/**
 * @openapi
 * components:
 *   schemas:
 *     Trip:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Custom trip id
 *           example: alpine-panorama
 *         name:
 *           type: string
 *           example: Alpine Panorama Express
 *         description:
 *           type: string
 *           example: Journey through the Japanese Alps with stunning mountain views and traditional villages.
 *         region:
 *           type: string
 *           example: central
 *         startStation:
 *           type: string
 *           description: Station id (see the stations collection)
 *           example: nagoya
 *         endStation:
 *           type: string
 *           example: toyama
 *         duration:
 *           type: string
 *           example: 4.5 hours
 *         distance:
 *           type: number
 *           description: Distance in kilometres
 *           example: 180
 *         highlights:
 *           type: array
 *           items:
 *             type: string
 *           example:
 *             - Mount Tateyama views
 *             - Hida River gorge
 *             - Traditional alpine villages
 *         bestSeason:
 *           type: string
 *           example: autumn
 *         operatingMonths:
 *           type: array
 *           items:
 *             type: integer
 *           example: [4, 5, 6, 7, 8, 9, 10, 11]
 *         imageUrl:
 *           type: string
 *           example: /images/routes/alpine-panorama.png
 *
 *     TripUpdate:
 *       type: object
 *       description: Fields that can be updated for an existing trip.
 *       properties:
 *         name:
 *           type: string
 *           example: Alpine Panorama Express
 *         description:
 *           type: string
 *           example: Journey through the Japanese Alps with stunning mountain views.
 *         region:
 *           type: string
 *           example: central
 *         startStation:
 *           type: string
 *           example: nagoya
 *         endStation:
 *           type: string
 *           example: toyama
 *         duration:
 *           type: string
 *           example: 4.5 hours
 *         distance:
 *           type: number
 *           example: 180
 *         highlights:
 *           type: array
 *           items:
 *             type: string
 *         bestSeason:
 *           type: string
 *           example: autumn
 *         operatingMonths:
 *           type: array
 *           items:
 *             type: integer
 *           example: [4, 5, 6, 7, 8, 9, 10, 11]
 *         imageUrl:
 *           type: string
 *           example: /images/routes/alpine-panorama.png
 *         scheduleIds:
 *           type: array
 *           description: Schedule IDs to associate with the trip.
 *           items:
 *             type: integer
 *             example: 1
 */

/**
 * @openapi
 * /api/trips:
 *   get:
 *     summary: Search, filter and page through trips
 *     description: >
 *       Returns trips 10 at a time by default, sorted by name. Every filter is optional and
 *       filters can be combined. The pagination metadata counts only the trips that match.
 *     tags:
 *       - Trips
 *     parameters:
 *       - in: query
 *         name: q
 *         description: Keyword search. Case-insensitive match anywhere in the trip name or description (1-100 characters).
 *         schema:
 *           type: string
 *           maxLength: 100
 *           example: gorge
 *       - in: query
 *         name: region
 *         description: Only trips in this region. Allowed values are the regions that exist in the database.
 *         schema:
 *           type: string
 *           example: kansai
 *       - in: query
 *         name: season
 *         description: Only trips whose best season is this season.
 *         schema:
 *           type: string
 *           example: autumn
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - in: query
 *         name: sort
 *         description: Field to sort by
 *         schema:
 *           type: string
 *           enum: [name, region, bestSeason, distance]
 *           default: name
 *       - $ref: '#/components/parameters/OrderParam'
 *     responses:
 *       200:
 *         description: One page of matching trips. No matches, or a page past the last one, returns an empty data array.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Trip'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *                 query:
 *                   type: object
 *                   description: The search, filters and sort that were applied
 *                   properties:
 *                     q:
 *                       type: string
 *                       example: gorge
 *                     region:
 *                       type: string
 *                       example: kansai
 *                     season:
 *                       type: string
 *                       example: autumn
 *                     sort:
 *                       type: string
 *                       example: name
 *                     order:
 *                       type: string
 *                       example: asc
 *       400:
 *         description: Invalid q, region, season, page, limit, sort or order
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ValidationError'
 *             example:
 *               message: Invalid query parameters
 *               errors:
 *                 - field: limit
 *                   message: limit must be a whole number between 1 and 50.
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/trips', getAllTrips);

/**
 * @openapi
 * /api/trips/{id}:
 *   get:
 *     summary: Get one trip by id
 *     tags:
 *       - Trips
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The custom trip id, such as alpine-panorama
 *         schema:
 *           type: string
 *           example: alpine-panorama
 *     responses:
 *       200:
 *         description: Trip returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Trip'
 *       404:
 *         description: Trip not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Trip not found
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/trips/:id', getTripById);

/**
 * @openapi
 * /api/trips/{id}:
 *   put:
 *     summary: Update a trip
 *     tags:
 *       - Trips
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/TripUpdate'
 *     responses:
 *       200:
 *         description: Trip updated successfully
 *       400:
 *         description: Invalid trip data or schedule selection
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Trip not found
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.put('/api/trips/:id', requireApiRole('admin'), updateTrip);

/**
 * @openapi
 * /api/trips/{id}:
 *   delete:
 *     summary: Delete a trip
 *     tags:
 *       - Trips
 *     security:
 *       - sessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Trip deleted successfully
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Admin role required
 *       404:
 *         description: Trip not found
 *       409:
 *         description: Trip has associated schedules or bookings
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.delete('/api/trips/:id', requireApiRole('admin'), deleteTrip);

// ===== FS2: Schedules API =====

/**
 * @openapi
 * components:
 *   schemas:
 *     Schedule:
 *       type: object
 *       properties:
 *         id: { type: integer, example: 1 }
 *         tripId: { type: string, example: alpine-panorama }
 *         departureTime: { type: string, example: '08:30' }
 *         arrivalTime: { type: string, example: '13:00' }
 *         daysOfWeek:
 *           type: array
 *           items: { type: string, example: monday }
 *         status: { type: boolean, example: true }
 * /api/schedules:
 *   get:
 *     summary: List all schedules
 *     description: Returns every schedule, sorted by ID.
 *     tags:
 *       - Schedules
 *     responses:
 *       200:
 *         description: Schedules returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Schedule'
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/schedules', getSchedules);

/**
 * @openapi
 * /api/trips/{tripId}/schedules:
 *   get:
 *     summary: List the schedules for one trip
 *     tags:
 *       - Schedules
 *     parameters:
 *       - in: path
 *         name: tripId
 *         required: true
 *         schema:
 *           type: string
 *         example: alpine-panorama
 *     responses:
 *       200:
 *         description: Trip schedules returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Schedule'
 *       404:
 *         description: Trip not found
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/trips/:tripId/schedules', getTripSchedules);

/**
 * @openapi
 * /api/schedules/{id}:
 *   get:
 *     summary: Get a schedule by ID
 *     tags:
 *       - Schedules
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: Schedule returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Schedule'
 *       400:
 *         description: Invalid schedule ID
 *       404:
 *         description: Schedule not found
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/schedules/:id', getSchedule);

// ===== FS3: Bookings API =====
// ===== FS2: User Dashboard API =====
// ===== FS2: User Dashboard API =====

/**
 * @openapi
 * /api/my-bookings:
 *   get:
 *     summary: Get bookings belonging to the logged-in user
 *     description: Returns bookings where at least one passenger has the logged-in user's email address.
 *     tags:
 *       - User Dashboard
 *     responses:
 *       200:
 *         description: User bookings returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: string
 *                   createdAt:
 *                     type: string
 *                   scheduleId:
 *                     type: string
 *                   tripId:
 *                     type: string
 *                   ticketClass:
 *                     type: string
 *                   selectedDay:
 *                     type: string
 *                   passengers:
 *                     type: array
 *                     items:
 *                       type: object
 *       401:
 *         description: User is not authenticated
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Authentication required
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/my-bookings', requireApiLogin, getMyBookings);

/**
 * @openapi
 * /api/bookings:
 *   get:
 *     summary: List bookings visible to the signed-in user
 *     description: >
 *       Requires an authenticated session. Admins receive all bookings.
 *       Other users receive only bookings where a passenger's email matches
 *       their account email. Results are sorted newest first and paged with a
 *       default page size of 10. Optional filters include ticketClass,
 *       startDate and endDate (YYYY-MM-DD, inclusive).
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *       - in: query
 *         name: ticketClass
 *         schema:
 *           type: string
 *         example: standard
 *       - in: query
 *         name: startDate
 *         description: Inclusive booking start date
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: endDate
 *         description: Inclusive booking end date
 *         schema:
 *           type: string
 *           format: date
 *     tags:
 *       - Bookings
 *     responses:
 *       200:
 *         description: Bookings returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                 meta:
 *                   type: object
 *                   properties:
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 *                     totalItems:
 *                       type: integer
 *                     totalPages:
 *                       type: integer
 *                     sort:
 *                       type: string
 *                       example: createdAt
 *                     order:
 *                       type: string
 *                       example: desc
 *                     filters:
 *                       type: object
 *             example:
 *               data:
 *                 - id: JRW6GCNMRM
 *                   createdAt: "2026-11-16T18:57:21.317Z"
 *                   scheduleId: "1"
 *                   tripId: alpine-panorama
 *                   ticketClass: standard
 *                   selectedDay: friday
 *                   passengers:
 *                     - firstName: Test
 *                       lastName: Testy
 *                       email: test@example.com
 *                       phone: "4799999999"
 *               meta:
 *                 page: 1
 *                 limit: 10
 *                 totalItems: 1
 *                 totalPages: 1
 *                 sort: createdAt
 *                 order: desc
 *       400:
 *         description: Invalid page, limit or filter
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *       401:
 *         description: No authenticated session
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Authentication required
 *       500:
 *         description: Failed to retrieve bookings
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Failed to fetch bookings
 */
router.get('/api/bookings', requireApiLogin, bookingsApi);

/**
 * @openapi
 * /api/bookings/schedules:
 *   get:
 *     summary: List the schedules a booking can be moved to
 *     description: >
 *       Requires an authenticated session. Returns every schedule's id, trip,
 *       departure time and operating days, used by the booking admin page to
 *       build the schedule options when a booking is edited.
 *     tags:
 *       - Bookings
 *     responses:
 *       200:
 *         description: Schedules returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: integer
 *                   tripId:
 *                     type: string
 *                   departureTime:
 *                     type: string
 *                   daysOfWeek:
 *                     type: array
 *                     items:
 *                       type: string
 *             example:
 *               - id: 1
 *                 tripId: alpine-panorama
 *                 departureTime: "08:30"
 *                 daysOfWeek: [monday, tuesday, wednesday, thursday, friday]
 *       401:
 *         description: No authenticated session
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Authentication required
 *       500:
 *         description: Failed to list schedules
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Failed to list booking schedules
 */
router.get('/api/bookings/schedules', requireApiLogin, listBookingSchedules);
/**
 * @openapi
 * /api/bookings/{id}:
 *   get:
 *     summary: Get one booking
 *     description: Admins can view any booking; other users only their own.
 *     tags:
 *       - Bookings
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Booking returned
 *       401:
 *         description: Authentication required
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Booking not found
 *       500:
 *         description: Failed to fetch booking
 */
router.get('/api/bookings/:id', requireApiLogin, getBookingById);

router.put('/api/bookings/:id', requireApiLogin, updateBooking);
/**
 * @openapi
 * /api/bookings/{id}:
 *   put:
 *     summary: Update a booking's trip, schedule, day or ticket class
 *     description: >
 *       Requires an authenticated session. Admins can update any booking; other
 *       users can only update bookings where a passenger's email matches their
 *       account email. tripId, scheduleId and selectedDay default to the
 *       booking's current values. The schedule must belong to the trip and run on
 *       the selected day, and the ticket class must be available on that day.
 *     tags:
 *       - Bookings
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The booking's confirmation id
 *         schema:
 *           type: string
 *         example: JRW6GCNMRM
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - ticketClass
 *             properties:
 *               ticketClass:
 *                 type: string
 *                 example: premium
 *               tripId:
 *                 type: string
 *                 example: alpine-panorama
 *               scheduleId:
 *                 type: string
 *                 description: Numeric schedule id, sent as a string
 *                 example: "1"
 *               selectedDay:
 *                 type: string
 *                 example: friday
 *     responses:
 *       200:
 *         description: The updated booking
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *             example:
 *               id: JRW6GCNMRM
 *               scheduleId: "1"
 *               tripId: alpine-panorama
 *               ticketClass: premium
 *               selectedDay: friday
 *       400:
 *         description: Missing or invalid ticket class, trip, schedule or day
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Ticket class is not available on the selected day
 *       401:
 *         description: No authenticated session
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Authentication required
 *       403:
 *         description: The booking does not belong to the signed-in user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Forbidden
 *       404:
 *         description: No booking has this id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Booking not found
 *       409:
 *         description: The booking changed while it was being edited
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: The booking changed. Reload it and try again.
 *       500:
 *         description: Failed to update the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Failed to update booking
 *   delete:
 *     summary: Delete a booking
 *     description: >
 *       Requires an authenticated session. Admins can delete any booking; other
 *       users can only delete bookings where a passenger's email matches their
 *       account email.
 *     tags:
 *       - Bookings
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         description: The booking's confirmation id
 *         schema:
 *           type: string
 *         example: JRW6GCNMRM
 *     responses:
 *       204:
 *         description: Booking deleted (no response body)
 *       401:
 *         description: No authenticated session
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Authentication required
 *       403:
 *         description: The booking does not belong to the signed-in user
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Forbidden
 *       404:
 *         description: No booking has this id
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Booking not found
 *       500:
 *         description: Failed to delete the booking
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Message'
 *             example:
 *               message: Failed to delete booking
 */

router.delete('/api/bookings/:id', requireApiLogin, deleteBooking);

// ===== FS4: Ticket Classes API =====

/**
 * @openapi
 * /api/ticket-classes:
 *   get:
 *     summary: Get all ticket classes or filter by available weekday
 *     tags:
 *       - Ticket Classes
 *     parameters:
 *       - in: query
 *         name: day
 *         required: false
 *         schema:
 *           type: string
 *           enum:
 *             - monday
 *             - tuesday
 *             - wednesday
 *             - thursday
 *             - friday
 *             - saturday
 *             - sunday
 *         description: Filter ticket classes by available weekday
 *     responses:
 *       200:
 *         description: Ticket classes returned successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/TicketClass'
 *             example:
 *               - class: standard
 *                 name: Standard Class
 *                 pricePerKm: 80
 *                 availableDays:
 *                   - monday
 *                   - tuesday
 *                   - wednesday
 *       400:
 *         description: Invalid or missing weekday when filtering
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 validDays:
 *                   type: array
 *                   items:
 *                     type: string
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/ticket-classes', (req, res) => {
  if (req.query.day !== undefined) {
    return getTicketClassesForDay(req, res);
  }

  return getAllTicketClasses(req, res);
});

// ===== FS5: Stations API =====
/**
 * @openapi
 * /api/stations:
 *   get:
 *     summary: Get all stations
 *     tags:
 *       - Stations
 *     responses:
 *       200:
 *         description: Stations returned successfully
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get("/api/stations", getAllStations);

/**
 * @openapi
 * /api/stations/{id}:
 *   get:
 *     summary: Get a station by ID
 *     tags:
 *       - Stations
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Station returned successfully
 *       404:
 *         description: Station not found
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get("/api/stations/:id", getStationById);

// ===== W04 FS3: User administration API =====
/**
 * @openapi
 * components:
 *   securitySchemes:
 *     SessionCookie:
 *       type: apiKey
 *       in: cookie
 *       name: connect.sid
 *   schemas:
 *     AdminUser:
 *       type: object
 *       properties:
 *         id: { type: string, example: 507f1f77bcf86cd799439011 }
 *         displayName: { type: string, example: Aiko Tanaka }
 *         username: { type: string, example: aiko.tanaka }
 *         email: { type: string, example: aiko@example.com }
 *         role: { type: string, enum: [customer, admin] }
 *     UserUpdate:
 *       type: object
 *       properties:
 *         displayName: { type: string, maxLength: 60 }
 *         username: { type: string, pattern: '^[a-z0-9._-]{3,30}$' }
 *         email: { type: string, format: email }
 *         role: { type: string, enum: [customer, admin] }
 *       additionalProperties: false
 */

/**
 * @openapi
 * /api/users:
 *   get:
 *     summary: List registered users by page
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - $ref: '#/components/parameters/PageParam'
 *       - $ref: '#/components/parameters/LimitParam'
 *       - in: query
 *         name: q
 *         description: Case-insensitive substring search across display name, username, and email. Use 1 to 100 characters after trimming, or omit to skip keyword filtering.
 *         schema: { type: string, minLength: 1, example: ana }
 *       - in: query
 *         name: role
 *         description: Limit results to users with this role.
 *         schema: { type: string, enum: [customer, admin] }
 *     responses:
 *       200:
 *         description: A page of users sorted by username, without authentication fields
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/AdminUser' }
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *                 query:
 *                   type: object
 *                   properties:
 *                     sort: { type: string, example: username }
 *                     order: { type: string, example: asc }
 *                     q: { type: string, example: ana }
 *                     role: { type: string, enum: [customer, admin] }
 *       400:
 *         description: Invalid pagination or filter parameters
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ValidationError' }
 *       401:
 *         description: Authentication required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Message' }
 *       403:
 *         description: Administrator role required
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Message' }
 *       500:
 *         $ref: '#/components/responses/ServerError'
 */
router.get('/api/users', requireApiRole('admin'), getUsersPage);

/**
 * @openapi
 * /api/users/{id}:
 *   get:
 *     summary: Retrieve an individual user
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: User details returned without authentication fields
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AdminUser' }
 *       400: { description: Invalid MongoDB user ID }
 *       401: { description: Authentication required }
 *       403: { description: Administrator role required }
 *       404: { description: User not found }
 *       500: { $ref: '#/components/responses/ServerError' }
 *   put:
 *     summary: Update user profile or role
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UserUpdate' }
 *     responses:
 *       200:
 *         description: Updated user returned without authentication fields
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/AdminUser' }
 *       400: { description: Invalid ID, field, or request body }
 *       401: { description: Authentication required }
 *       403: { description: Administrator self-protection denied the change }
 *       404: { description: User not found }
 *       409: { description: Username or email already exists }
 *       500: { $ref: '#/components/responses/ServerError' }
 *   patch:
 *     summary: Partially update user profile or role
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UserUpdate' }
 *     responses:
 *       200: { description: Updated user returned }
 *       400: { description: Invalid ID, field, or request body }
 *       401: { description: Authentication required }
 *       403: { description: Administrator self-protection denied the change }
 *       404: { description: User not found }
 *       409: { description: Username or email already exists }
 *       500: { $ref: '#/components/responses/ServerError' }
 *   delete:
 *     summary: Delete a registered user
 *     tags: [Users]
 *     security:
 *       - SessionCookie: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: User deleted
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Message' }
 *       400: { description: Invalid MongoDB user ID }
 *       401: { description: Authentication required }
 *       403: { description: Administrator role required or self-delete denied }
 *       404: { description: User not found }
 *       500: { $ref: '#/components/responses/ServerError' }
 */
router.get('/api/users/:id', requireApiRole('admin'), getUserById);
router.put('/api/users/:id', requireApiRole('admin'), updateUser);
router.patch('/api/users/:id', requireApiRole('admin'), updateUser);
router.delete('/api/users/:id', requireApiRole('admin'), deleteUser);

export default router;
