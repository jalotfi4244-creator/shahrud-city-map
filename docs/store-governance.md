# Store location governance

## Non-negotiable source rule

The public map must never discover, import, infer, or display store locations from OpenStreetMap or another third-party POI feed. The current city export removes `shop` tags and standalone shop-only POIs before retaining GeoJSON, while preserving features that also carry base-map geometry tags such as `building` or `highway`. The raw PBF is only an ephemeral workflow intermediate and is not retained in the published data artifact. OSM is used for public base-map layers: roads, buildings, amenities, waterways, and green/open space.

Every store point shown on the public map must originate from a record explicitly created and approved by a Shahrud map administrator. Geographic proximity to a building, road, or amenity does not establish a store-to-building relationship.

## Initial operating model

The first release is administrator-operated:

1. An authenticated administrator creates a store record.
2. The administrator chooses its exact map coordinate and, where known, its entrance/building relationship.
3. The administrator reviews the name, category, address, and contact details.
4. The record remains private until the administrator marks it approved.
5. Only approved and non-suspended records are returned by public map queries.
6. Changes to a live record are audited; deletion should normally be a soft retirement so historical references are not lost.

Do not expose a public store-creation endpoint in the initial release. Merchant self-service, if introduced later, must create a private submission for review and must not publish a point directly.

## Suggested data model

### stores

- id: UUID primary key.
- name: required public display name.
- category_id: required controlled category.
- latitude, longitude: required WGS84 point, validated against the supported Shahrud coverage.
- address_text: optional human-readable address.
- building_id: nullable reference to a mapped building; set only after explicit admin verification.
- entrance_id: nullable reference to a mapped entrance; never inferred from nearest geometry.
- floor_label, unit_label: optional.
- phone, website: optional public contact fields.
- status: draft, approved, suspended, or retired.
- created_by_admin_id, updated_by_admin_id, approved_by_admin_id: required audit identities as applicable.
- created_at, updated_at, approved_at, retired_at: UTC timestamps.

### store_categories

Controlled Persian category names, stable machine keys, display order, and active/inactive state. Public filters use these keys, not arbitrary merchant-entered strings.

### store_audit_log

Append-only history for create, coordinate change, category change, approval, suspension, and retirement. Store actor, timestamp, action, and before/after values.

### store_submissions (future only)

If merchant submissions are added later, keep them in a separate private table with pending, approved, or rejected review state. Approval must create or update a stores record through an admin action. A submission must never appear in public map responses.

## Public map contract

A future endpoint such as GET /api/map/stores?bbox=west,south,east,north&category=... may return only:

- status = approved;
- records inside the requested map extent;
- public fields only (no admin IDs, internal notes, or audit data).

The endpoint must validate bounding-box limits, cap result size, normalize Persian search text, and return stable IDs. Public map tiles/queries must not include draft, suspended, retired, or pending-submission records.

Store data is a separate application layer and must not be baked into the OSM PMTiles archive. This allows administrators to update store coordinates and approval state without rebuilding the city base map.

## Current implementation boundary

This document defines the governance and target data contract. D1-compatible SQL migrations are present at `database/migrations/0001_store_admin.sql` and `database/migrations/0002_store_audit_immutability.sql`. The second migration makes audit rows append-only, preserves the original creator identity and creation timestamp, and blocks hard deletion of stores in favor of retirement. These migrations have not been applied to a database. The repository still has a static Worker foundation and does not yet have a configured database, administrator authentication, or store CRUD API. Do not claim that store management is implemented until persistent storage, admin authorization, audit logging, and public approved-only filtering are all in place.