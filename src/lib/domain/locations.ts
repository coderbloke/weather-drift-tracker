import type { LocationPoint } from "./types";

export const DEFAULT_LOCATION: LocationPoint = {
  id: "47.498,19.040",
  name: "Budapest",
  country: "Hungary",
  admin1: "Budapest",
  latitude: 47.4979,
  longitude: 19.0402,
  timezone: "Europe/Budapest",
};

export const PRESET_LOCATIONS: LocationPoint[] = [
  DEFAULT_LOCATION,
  {
    id: "51.507,-0.128",
    name: "London",
    country: "United Kingdom",
    admin1: "England",
    latitude: 51.5074,
    longitude: -0.1278,
    timezone: "Europe/London",
  },
  {
    id: "59.914,10.752",
    name: "Oslo",
    country: "Norway",
    admin1: "Oslo",
    latitude: 59.9139,
    longitude: 10.7522,
    timezone: "Europe/Oslo",
  },
  {
    id: "40.713,-74.006",
    name: "New York",
    country: "United States",
    admin1: "New York",
    latitude: 40.7128,
    longitude: -74.006,
    timezone: "America/New_York",
  },
  {
    id: "35.676,139.650",
    name: "Tokyo",
    country: "Japan",
    admin1: "Tokyo",
    latitude: 35.6762,
    longitude: 139.6503,
    timezone: "Asia/Tokyo",
  },
];

export function makeLocationKey(latitude: number, longitude: number): string {
  return `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
}

export function formatLocationSubtitle(location: LocationPoint): string {
  const parts = [location.admin1, location.country].filter(
    (part): part is string => Boolean(part && part !== location.name)
  );
  if (parts.length > 0) return parts.join(", ");
  return `${location.latitude.toFixed(2)}°, ${location.longitude.toFixed(2)}°`;
}
