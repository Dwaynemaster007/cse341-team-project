import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import request from 'supertest';
import app from '../app.js';

// The same starter data that tests/setup.js loads into the temporary database before every test.
// Expected results are worked out from this data, so the tests keep working if trips are added.
const seededTrips = JSON.parse(
  readFileSync(new URL('../src/db/seeds/trips.json', import.meta.url), 'utf8')
);
const idsWhere = (predicate) => seededTrips.filter(predicate).map((trip) => trip.id).sort();

// Requests every page of a query, one after another, and returns all the pages' bodies.
const fetchAllPages = async (query) => {
  const pages = [];
  let page = 1;
  let hasNextPage = true;

  while (hasNextPage) {
    const response = await request(app).get(`/api/trips?${query}&page=${page}`);
    expect(response.status).toBe(200);
    pages.push(response.body);
    hasNextPage = response.body.pagination.hasNextPage;
    page += 1;
  }

  return pages;
};

describe('GET /api/trips pagination (W06)', () => {
  test('walking every page with limit=4 returns each seeded trip exactly once', async () => {
    const pages = await fetchAllPages('limit=4');
    const ids = pages.flatMap((body) => body.data.map((trip) => trip.id));

    expect(pages).toHaveLength(Math.ceil(seededTrips.length / 4));
    expect(ids).toHaveLength(seededTrips.length);
    expect([...ids].sort()).toEqual(idsWhere(() => true));
  });

  test('every page reports consistent metadata for its position', async () => {
    const pages = await fetchAllPages('limit=4');

    pages.forEach((body, index) => {
      expect(body.pagination).toEqual({
        page: index + 1,
        limit: 4,
        totalItems: seededTrips.length,
        totalPages: pages.length,
        hasNextPage: index < pages.length - 1,
        hasPreviousPage: index > 0
      });
    });
  });

  test('the last page holds fewer results than the limit', async () => {
    const lastPage = Math.ceil(seededTrips.length / 4);
    const response = await request(app).get(`/api/trips?limit=4&page=${lastPage}`);

    expect(response.status).toBe(200);
    expect(response.body.data.length).toBe(seededTrips.length - (lastPage - 1) * 4);
    expect(response.body.data.length).toBeLessThan(4);
    expect(response.body.pagination).toMatchObject({ hasNextPage: false, hasPreviousPage: true });
  });

  test('the maximum limit of 50 is accepted', async () => {
    const response = await request(app).get('/api/trips?limit=50');

    expect(response.status).toBe(200);
    expect(response.body.pagination.limit).toBe(50);
  });

  test('trips with the same sort value keep a stable order across pages (id is the tie-breaker)', async () => {
    const pages = await fetchAllPages('region=kansai&sort=distance&limit=1');
    const ids = pages.map((body) => body.data[0].id);

    const expected = seededTrips
      .filter((trip) => trip.region === 'kansai')
      .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id))
      .map((trip) => trip.id);

    expect(ids).toEqual(expected);
  });
});

describe('GET /api/trips search and filters (W06)', () => {
  test('a filtered result spread over several pages returns every match once, with a short last page', async () => {
    const pages = await fetchAllPages('region=kansai&limit=2');
    const kansaiIds = idsWhere((trip) => trip.region === 'kansai');
    expect(kansaiIds.length).toBeGreaterThan(2);
    const ids = pages.flatMap((body) => body.data.map((trip) => trip.id));

    expect(pages).toHaveLength(Math.ceil(kansaiIds.length / 2));
    expect([...ids].sort()).toEqual(kansaiIds);
    expect(pages.at(-1).data.length).toBeLessThan(2);
    pages.forEach((body) => {
      expect(body.pagination.totalItems).toBe(kansaiIds.length);
      expect(body.query).toEqual({ region: 'kansai', sort: 'name', order: 'asc' });
    });
  });

  test('keyword search combined with a season filter returns only trips matching both', async () => {
    const response = await request(app).get('/api/trips?q=river&season=summer&limit=50');
    const expected = idsWhere(
      (trip) =>
        trip.bestSeason === 'summer' &&
        /river/i.test(`${trip.name} ${trip.description}`)
    );

    expect(expected.length).toBeGreaterThan(0);
    expect(response.status).toBe(200);
    expect(response.body.data.map((trip) => trip.id).sort()).toEqual(expected);
    expect(response.body.pagination.totalItems).toBe(expected.length);
  });

  test('region and season values are case-insensitive and trimmed', async () => {
    const response = await request(app).get('/api/trips?region=%20KANSAI%20&season=Summer');
    const expected = idsWhere((trip) => trip.region === 'kansai' && trip.bestSeason === 'summer');

    expect(expected.length).toBeGreaterThan(0);
    expect(response.status).toBe(200);
    expect(response.body.data.map((trip) => trip.id).sort()).toEqual(expected);
    expect(response.body.query).toMatchObject({ region: 'kansai', season: 'summer' });
  });

  test('surrounding spaces in the search text are ignored', async () => {
    const padded = await request(app).get('/api/trips?q=%20%20gorge%20%20');
    const plain = await request(app).get('/api/trips?q=gorge');

    expect(padded.status).toBe(200);
    expect(padded.body.query.q).toBe('gorge');
    expect(padded.body.data.map((trip) => trip.id)).toEqual(plain.body.data.map((trip) => trip.id));
  });

  test('the query metadata lists only the filters that were sent', async () => {
    const response = await request(app).get('/api/trips?season=winter');

    expect(response.status).toBe(200);
    expect(response.body.query).toEqual({ season: 'winter', sort: 'name', order: 'asc' });
    expect(response.body.query).not.toHaveProperty('q');
    expect(response.body.query).not.toHaveProperty('region');
  });

  test('filters that match nothing return 200 with an empty page and zero totals', async () => {
    const response = await request(app).get('/api/trips?region=hokkaido&q=bamboo');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 10,
      totalItems: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false
    });
  });

  test('a page past the end of a filtered result is empty but still reports the filtered total', async () => {
    const kansaiCount = idsWhere((trip) => trip.region === 'kansai').length;
    const response = await request(app).get('/api/trips?region=kansai&page=2');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
    expect(response.body.pagination).toMatchObject({ page: 2, totalItems: kansaiCount, totalPages: 1 });
  });
});
