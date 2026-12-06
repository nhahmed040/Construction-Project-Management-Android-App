# Six-Workspace Application Architecture

## Purpose

Organize the existing construction project management application into six clear workspaces without removing, duplicating, or breaking existing features. Android and Windows continue to use the same web application and data model.

## Primary navigation

1. **Projects** — register, organize, access, and monitor projects.
2. **Contract Preparation** — prepare the complete tender/contract package before award.
3. **Contract Administration** — administer the awarded contract and its financial/commercial execution.
4. **Planning** — prepare and control the construction programme.
5. **Site Management** — record and manage actual site operations.
6. **Documents** — access the central project document register and document library.

## Workspace responsibilities

### 1. Projects
- Project registration and project type.
- Project profile, client, location, parties, team, roles, and permissions.
- Project dashboard and project-level status.
- Entry point to all other workspaces for the selected project.
- Keep design-only projects distinct from contract projects.

### 2. Contract Preparation
- Pre-award and contract-formation workflow.
- BoQ preparation and editing.
- Quantity takeoff and reinforcement/bar schedule preparation.
- Rate analysis, price library, cost estimate, and tender/contract documents.
- Review, approval, print/export, and contract finalization.
- Support draft, reviewed, approved, and finalized states.

### 3. Contract Administration
- Work from the signed/awarded contract baseline.
- Contract BoQ and original rates/quantities as controlled reference data.
- Measurement of executed quantities and progress valuation.
- Interim payment certificates, bills, retention, advance recovery, deductions, and final account.
- Variations, claims, instructions, and contract amendments.
- Cost and payment monitoring.

### 4. Planning
- Work breakdown structure and activity register.
- Activity durations, calendars, sequencing, and explicit dependencies.
- Overlapping work and relationship types.
- Baseline programme, Gantt chart, critical path, and float.
- Resource planning for labour and equipment.
- Progress update, delay analysis, and dependency-aware rescheduling.
- Baseline changes require a controlled revision/approval; actual progress must not silently rewrite the approved baseline.

### 5. Site Management
- Daily site diary and reports.
- Daily labour and equipment records.
- Materials received/used and site activity records.
- Site instructions, issues, inspections, and progress evidence.
- Actual progress updates feed Planning and Contract Administration through controlled links/approval.

### 6. Documents
- Central document register across all project types.
- Drawings, specifications, contract documents, BoQs, takeoffs, programmes, site records, payment certificates, reports, and correspondence.
- Revision history, status, approval, and latest-approved-version indicators.
- Documents remain accessible within their relevant project/workspace as well as from the central Documents workspace.

## Shared data and integrity rules

- BoQ, Takeoff, and Bar Schedule are shared capabilities, not separate duplicated datasets in each workspace.
- Contract Preparation owns the pre-award working package. On award, an immutable/versioned contract baseline is created for Contract Administration.
- Contract Administration records executed quantities, certificates, variations, and commercial events against that baseline. Never overwrite the signed baseline silently.
- Planning owns programme data. Site Management records actual execution. Approved baseline and actual progress remain distinguishable.
- Project identity, team membership, role permissions, offline storage, and optional cloud synchronization remain shared across workspaces.
- Existing exports, print layouts, calculations, imports, localization, and permissions must be retained unless a separately reviewed change is required.

## Navigation and responsive behavior

- Six workspaces are the top-level information architecture.
- On narrow Android screens, use a compact, readable navigation pattern (drawer or adaptive navigation) rather than forcing six cramped labels into a bottom bar.
- On wider screens and Windows, use a persistent sidebar or rail with clear active-workspace state.
- Keep project context visible and provide a consistent project switcher.
- Workspace navigation must not reset the selected project or lose unsaved work.
- Existing project-detail sections should be mapped into the appropriate workspace incrementally; do not delete legacy routes until equivalent destinations are verified.

## Incremental implementation sequence

1. **Navigation foundation:** add the six-workspace shell, responsive navigation, active state, and project context while preserving existing routes.
2. **Contract separation:** distinguish pre-award Contract Preparation from post-award Contract Administration and establish a versioned contract baseline.
3. **Planning integration:** separate programme preparation/baseline from progress control and connect actual progress safely.
4. **Site Management:** group daily operational records into a dedicated workspace and connect approved progress updates.
5. **Documents integration:** expose the existing document library/register consistently across project types and workspaces.
6. **Migration and verification:** map every legacy feature, preserve existing data, test offline/cloud permissions, Android layouts, Windows layouts, exports, and existing automated tests.

## Acceptance criteria

- All six workspaces are reachable and clearly named.
- Existing project records and all existing features remain accessible.
- No duplicate BoQ, Takeoff, or Bar Schedule records are created by navigation changes.
- Contract award preserves the approved contract baseline.
- Site actuals do not silently alter the approved programme baseline.
- Project roles and permissions apply consistently in every workspace.
- Navigation works on narrow Android and wide Windows layouts.
- Offline use and optional synchronization continue to work.
- Existing automated tests and build workflows pass.
