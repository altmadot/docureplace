import { createRequire } from 'node:module';
import { isIPv6 } from 'node:net';

import type { Reader, Response } from 'maxmind';
import maxmind from 'maxmind';
import { z } from 'zod';

import { env } from '../../utils/env';

export type IpLocation = {
  city: string | null;
  region: string | null;
  countryCode: string | null;
  /**
   * Human readable form, e.g. "Woodland Hills, California, US".
   */
  label: string;
};

// The DB-IP city database uses flat fields, unlike MaxMind's own nested layout.
const ZDbIpCityRecordSchema = z.object({
  city: z.string().optional(),
  state1: z.string().optional(),
  country_code: z.string().optional(),
});

type DatabaseFamily = 'ipv4' | 'ipv6';

const readers = new Map<DatabaseFamily, Promise<Reader<Response> | null>>();

const resolveDatabasePath = (family: DatabaseFamily) => {
  const override = env(
    family === 'ipv4' ? 'NEXT_PRIVATE_GEOIP_IPV4_DATABASE_PATH' : 'NEXT_PRIVATE_GEOIP_IPV6_DATABASE_PATH',
  );

  if (override) {
    return override;
  }

  return createRequire(import.meta.url).resolve(`@ip-location-db/dbip-city-mmdb/dbip-city-${family}.mmdb`);
};

// Each database is ~65MB in memory once opened, so it is only loaded the first time a lookup needs it.
const getReader = async (family: DatabaseFamily) => {
  const existing = readers.get(family);

  if (existing) {
    return await existing;
  }

  const opening = maxmind.open(resolveDatabasePath(family)).catch((err) => {
    console.error(`[GEOIP]: Could not open the ${family} location database`, err);

    return null;
  });

  readers.set(family, opening);

  return await opening;
};

const PRIVATE_ADDRESS_PATTERN =
  /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i;

/**
 * Approximate, city-level location of an IP address.
 *
 * Returns null when the address is private, unknown, or the lookup is turned off. VPNs, mobile
 * carriers and mail proxies routinely place people in the wrong city, so present this as approximate.
 */
export const lookupIpLocation = async (ipAddress: string | null | undefined): Promise<IpLocation | null> => {
  if (!ipAddress || env('NEXT_PRIVATE_GEOIP_DISABLED') === 'true' || PRIVATE_ADDRESS_PATTERN.test(ipAddress)) {
    return null;
  }

  if (!maxmind.validate(ipAddress)) {
    return null;
  }

  const reader = await getReader(isIPv6(ipAddress) ? 'ipv6' : 'ipv4');

  const record = ZDbIpCityRecordSchema.safeParse(reader?.get(ipAddress));

  if (!record.success) {
    return null;
  }

  const city = record.data.city || null;
  const region = record.data.state1 || null;
  const countryCode = record.data.country_code || null;

  const label = [city, region, countryCode].filter(Boolean).join(', ');

  if (!label) {
    return null;
  }

  return {
    city,
    region,
    countryCode,
    label,
  };
};

/**
 * Looks up many addresses at once, returning a map keyed by address.
 */
export const lookupIpLocations = async (ipAddresses: Array<string | null | undefined>) => {
  const uniqueAddresses = [...new Set(ipAddresses.filter((ip): ip is string => Boolean(ip)))];

  const entries = await Promise.all(
    uniqueAddresses.map(async (ipAddress) => [ipAddress, await lookupIpLocation(ipAddress)] as const),
  );

  return new Map(entries);
};
