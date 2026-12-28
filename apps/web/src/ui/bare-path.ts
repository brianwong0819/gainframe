/** A path without its trailing slash: CloudFront also serves `/workout/`, the same page. */
export const barePath = (path: string): string => path.replace(/(.)\/$/, '$1')
