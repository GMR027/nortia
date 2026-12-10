import type { PhotoStatus } from './types'

export const PHOTO_STATUS_LABEL_KEY: Record<PhotoStatus, string> = {
  pending: 'detail.photoPending',
  approved: 'detail.photoApproved',
  rejected: 'detail.photoRejected',
  flagged: 'detail.photoFlagged',
  hidden: 'detail.photoHidden',
}

export const PHOTO_STATUS_CLASS: Record<PhotoStatus, string> = {
  pending: 'border-mercedes-accent/50 bg-map-primary-strong/90 text-mercedes-accent',
  approved: 'border-success/50 bg-success/15 text-success',
  rejected: 'border-danger/50 bg-danger/15 text-danger',
  flagged: 'border-warning/50 bg-warning/15 text-warning',
  hidden: 'border-map-border bg-map-primary-strong/90 text-map-muted',
}
