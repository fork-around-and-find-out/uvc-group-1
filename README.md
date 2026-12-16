# GIFTS-4-U Control Tower

HZ 2026/2027 UVC Team One's project for GIFTS-4-U: a supply chain platform that connects the GIFTS-4-U webshop and its control tower with the warehouse, the supplier Hong Kong Novelty Goods Inc., the print shop PRINTZ and DHL. This repository holds the analysis/design products and the implementation, all tracked through GitHub issues and pull requests.

## Getting started

1. Read [ISSUES_CREATION.md](ISSUES_CREATION.md) before opening issues.
2. To run everything (the backends in Docker and every frontend) with one command, start Docker Desktop and run `npm run dev` in `code/frontend`. See [code/frontend/README.md](code/frontend/README.md).
3. To run only the backend, see [code/backend/README.md](code/backend/README.md).

## Folders

1. [assignment/](assignment/) — the case brief and interview material
2. [products/](products/) — the analysis/design deliverables (persona, diagrams, specs, requirements, user stories, prototype, test plan, sprint reports)
3. [code/](code/) — the implementation

## Process

All work — analysis/design products and code alike — must be tracked through GitHub issues and resolved through pull requests. This is not optional: it's how you and your teammates stay able to follow what changed, why, and who reviewed it.

1. **Every piece of work starts as an issue.** Before you touch `products/` or `code/`, open an issue using one of the templates under **Issues → New issue**:
   - **Product Issue** — for analysis/design work (persona, diagrams, specs, prototype, UXD test plan, ...). One issue per deliverable, or per slice of a deliverable — see [ISSUES_CREATION.md](ISSUES_CREATION.md), Part A.
   - **Coding Issue** — for implementation work. One issue per acceptance criterion (vertical slice), or per sequence-diagram step/branch for cross-cutting concerns — see [ISSUES_CREATION.md](ISSUES_CREATION.md), Part B.

   Read [ISSUES_CREATION.md](ISSUES_CREATION.md) before opening issues — it explains how to split a story or product into issues that are small enough to review in one PR, and the size checks both templates ask you to confirm.

2. **No direct commits to the main branch.** All changes — product documents and code — are made on a branch and merged via a pull request. Never push straight to the main branch, even for "small" fixes.

3. **One issue → one branch → one pull request.** Name the branch after the issue, and reference the issue in the PR description with `Closes #<issue-number>` so the link shows up automatically and the issue closes on merge.

4. **Every pull request gets reviewed before merging.** A teammate (or, for product PRs, the reviewing pair using the **Peer Feedback** template) reviews the diff and leaves feedback on the issue/PR before it's merged. Don't merge your own PR without a review.

5. **Traceability is the point.** Because every change is: issue → branch → PR → review → merge, anyone (a teammate or us) can look at the issue tracker and reconstruct what was built, in what order, and who signed off on it. Skipping the process breaks that chain — it's the first thing we check when a milestone looks unclear.

## Case

See [assignment/assignment.md](assignment/assignment.md) for the case brief and [assignment/interviews.md](assignment/interviews.md) for the interview material it's based on.

## Products

See [products/products.md](products/products.md) for the list of analysis/design deliverables, [products/UVC-Requirements.md](products/UVC-Requirements.md) for the requirements, [products/GIFTS-4-U_User_Stories.md](products/GIFTS-4-U_User_Stories.md) for the user stories, and [ISSUES_CREATION.md](ISSUES_CREATION.md) for how to turn each product into issues.

## Code

- [code/backend/](code/backend/) — the microservice backend: one service per organisation (control tower, webshop, warehouse, Hong Kong, PRINTZ, DHL), an auth service, and an API gateway that is the single entry point for every client. See [code/backend/README.md](code/backend/README.md) for how to run it.
- [code/frontend/](code/frontend/) — one Svelte frontend per organisation. `npm run dev` there starts the backends and every frontend at once. See [code/frontend/README.md](code/frontend/README.md).
- [code/system-tests/](code/system-tests/) — the system tests: the whole application deployed in Docker and used through its portals in a browser, like its users do. See [code/system-tests/README.md](code/system-tests/README.md).
