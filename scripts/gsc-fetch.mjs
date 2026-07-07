#!/usr/bin/env node
// Fetch-uje Google Search Console podatke za drumko.app i pravi
// gsc-report.json — kompaktan izvor za growth agenta (.claude/agents/growth.md).
//
// Env varijable:
//   GOOGLE_APPLICATION_CREDENTIALS  putanja do service account JSON ključa (obavezno)
//   GSC_SITE_URL                    GSC property (default: sc-domain:drumko.app)
//                                    ako je property tipa URL-prefix, koristi npr.
//                                    https://drumko.app/

import { google } from 'googleapis';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SITE_URL = process.env.GSC_SITE_URL || 'sc-domain:drumko.app';
const CREDENTIALS_PATH = process.env.GOOGLE_APPLICATION_CREDENTIALS;
const BACKLOG_PATH = path.join(__dirname, '..', 'CONTENT_BACKLOG.md');
const OUTPUT_PATH = path.join(__dirname, 'gsc-report.json');

const LOOKBACK_DAYS = 28;
const GSC_LAG_DAYS = 3; // GSC podaci kasne 2-3 dana pre nego što su 'final'

const NEW_ROUTE_MIN_IMPRESSIONS = 20;
const NEW_ROUTE_POSITION_MIN = 5;
const NEW_ROUTE_POSITION_MAX = 20;
const ROUTE_QUERY_PATTERN =
  /beograd.*(grcka|gr[cč]ka|crna\s?gora|hrvatska|makedonija|bugarska|ma[dđ]arska|rumunija|slovenija|bosna|albanija|banja|planina)/i;

const UNDERPERFORMING_MIN_IMPRESSIONS = 50;
const UNDERPERFORMING_MAX_CTR = 0.02;

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function getDateRange() {
  const end = new Date();
  end.setDate(end.getDate() - GSC_LAG_DAYS);
  const start = new Date(end);
  start.setDate(start.getDate() - (LOOKBACK_DAYS - 1));
  return { startDate: formatDate(start), endDate: formatDate(end) };
}

const SR_DIACRITICS = { č: 'c', ć: 'c', š: 's', ž: 'z', đ: 'dj' };

function normalize(str) {
  return str
    .toLowerCase()
    .replace(/[čćšžđ]/g, (ch) => SR_DIACRITICS[ch])
    .replace(/[^a-z0-9\s-]/g, '')
    .trim();
}

// Postojeći backlog slugovi su svi "beograd-{destinacija}" — izvlačimo
// destinaciju da provalimo da li GSC upit već ima svoju stranicu.
function readBacklogDestinations() {
  const text = fs.readFileSync(BACKLOG_PATH, 'utf-8');
  const slugs = text.match(/\bbeograd-[a-z0-9-]+/g) || [];
  return [...new Set(slugs.map((s) => s.replace(/^beograd-/, '')))];
}

async function queryGSC(auth, dimensions, dateRange) {
  const searchconsole = google.searchconsole({ version: 'v1', auth });
  const res = await searchconsole.searchanalytics.query({
    siteUrl: SITE_URL,
    requestBody: {
      startDate: dateRange.startDate,
      endDate: dateRange.endDate,
      dimensions,
      dataState: 'final',
      rowLimit: 5000,
    },
  });
  return res.data.rows || [];
}

async function main() {
  if (!CREDENTIALS_PATH || !fs.existsSync(CREDENTIALS_PATH)) {
    throw new Error(
      `GOOGLE_APPLICATION_CREDENTIALS nije postavljen ili fajl ne postoji: ${CREDENTIALS_PATH}`
    );
  }

  const auth = new google.auth.GoogleAuth({
    keyFile: CREDENTIALS_PATH,
    scopes: ['https://www.googleapis.com/auth/webmasters.readonly'],
  });

  const dateRange = getDateRange();
  const destinations = readBacklogDestinations();

  // Dva odvojena pozivi — kombinovanje dimenzija (query+page) uzrokuje
  // sampling u GSC API-ju.
  const [queryRows, pageRows] = await Promise.all([
    queryGSC(auth, ['query'], dateRange),
    queryGSC(auth, ['page'], dateRange),
  ]);

  const newRouteCandidates = [];
  for (const row of queryRows) {
    const query = row.keys[0];
    const { impressions, position } = row;

    const isPositionGap =
      impressions > NEW_ROUTE_MIN_IMPRESSIONS &&
      position >= NEW_ROUTE_POSITION_MIN &&
      position <= NEW_ROUTE_POSITION_MAX;
    const isRoutePair = ROUTE_QUERY_PATTERN.test(query);
    if (!isPositionGap && !isRoutePair) continue;

    const normalizedQuery = normalize(query);
    const alreadyCovered = destinations.some((dest) => normalizedQuery.includes(dest));
    if (alreadyCovered) continue;

    newRouteCandidates.push({
      query,
      impressions,
      position: Math.round(position * 10) / 10,
    });
  }
  newRouteCandidates.sort((a, b) => b.impressions - a.impressions);

  const underperformingPages = pageRows
    .filter(
      (row) => row.impressions > UNDERPERFORMING_MIN_IMPRESSIONS && row.ctr < UNDERPERFORMING_MAX_CTR
    )
    .map((row) => ({
      page: row.keys[0],
      impressions: row.impressions,
      ctr: Math.round(row.ctr * 1000) / 1000,
      position: Math.round(row.position * 10) / 10,
    }))
    .sort((a, b) => b.impressions - a.impressions);

  const report = {
    period: `${dateRange.startDate} to ${dateRange.endDate}`,
    new_route_candidates: newRouteCandidates,
    underperforming_pages: underperformingPages,
  };

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(report, null, 2));
  console.log(
    `gsc-fetch: ${newRouteCandidates.length} kandidata za nove rute, ${underperformingPages.length} slabih stranica -> ${OUTPUT_PATH}`
  );
}

main().catch((err) => {
  console.error('gsc-fetch.mjs greška:', err);
  process.exit(1);
});
