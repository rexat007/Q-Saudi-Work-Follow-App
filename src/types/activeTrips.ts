/** Trip statuses that still need field work. Includes legacy status names
 * still used by field screens (LOADED, ARRIVED, UNLOADING). Max 30 values for `in`. */
export const ACTIVE_TRIP_STATUSES = [
  'DRAFT', 'DISPATCHED', 'AT_ORIGIN', 'LOADING', 'LOADED', 'WEIGHED_ORIGIN',
  'IN_TRANSIT', 'ARRIVED', 'AT_DESTINATION', 'UNLOADING', 'WEIGHED_DESTINATION', 'OFFLOADED',
] as const;

/** Firestore Timestamps travel and are stored as tagged values, restored before decoding. */
export const TIMESTAMP_TAG = '__fsTimestamp';
