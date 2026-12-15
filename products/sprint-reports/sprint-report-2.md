# Sprint 2 – report

| Field      | Value                                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start date | 30-11-2026                                                                                                                                                        |
| End date   | 13-12-2026                                                                                                                                                        |
| Sprint #   | 2                                                                                                                                                                 |
| Group      | Group 1 (GitHub: fork-around-and-find-out)                                                                                                                        |
| Students   | Lukas (LukasBooCode)<br>Dari (DariMasu)<br>Ula (gedvula)<br>Andrei (Andrei-Cristiann)<br>Tyrone (Tyrone123457890)                                                |
| Topic      | GIFTS-4-U supply chain Control Tower: one platform connecting the webshop, warehouse, Hong Kong Novelty Goods (supplier), PRINTZ (production) and DHL (transport) |

## Related System requirements (sprint backlog)

Sprint 2 was the first build sprint. Every organisation got its own microservice (backend) and portal (frontend), and the team built the must-have user stories US-001 – US-042 (wiki page "Must-have user stories", issue #133). The milestone "demo 2" holds 73 issues; 69 are closed. The user stories trace to these requirements:

- FR6 – Re-order threshold per product (US-001)
- FR19 / FR57 / FR27 – Order a customized product, a pre-made product, or several products at once (US-004 – US-006)
- FR20 / FR23 / FR24 – Stock level and delivery time in the webshop (US-002, US-003, US-008)
- FR22 / FR48 – Register as consumer or business; B2B production orders first (US-007, US-014)
- FR2 / FR39 – Open orders grouped by status; active production orders at PRINTZ (US-009, US-013; raised, not yet validated)
- FR34 / FR35 / FR45 – Production requests with all customization details, linked to the customer order and SKU (US-010 – US-012)
- FR11 / FR12 / FR14 / FR15 / FR17 / FR32 – Purchase orders to Hong Kong: receive, status, overview, exceptions, expected arrival (US-015 – US-020)
- FR50 / FR51 / FR53 – Shipment details to DHL, real-time transport status, orders in transit (US-021 – US-024, US-028)
- FR3 / FR55 – Delays: alert, task and new expected delivery (US-025 – US-027; FR55 raised, not yet validated)
- FR36 / FR40 – Production status and estimated completion date at PRINTZ (US-029, US-030)
- FR9 – Sales trends and dead stock (US-031, US-032)
- Event flow only (no must-have FR): order details to the warehouse, stock changes and flows in the Control Tower, receptions at the warehouse and PRINTZ, order ownership, latest status in the webshop (US-033 – US-042)

## Tasks

| Task | Assignee | Estimated hours | Spend hours | Progress |
|---|---|---|---|---|
| #92 Set up control tower microservice | Dari | 3 hours | 3 hours | Done (PR #103) |
| #93 Set up webshop microservice | Lukas | 3 hours | 6 hours | Done (PR #123) |
| #94 Set up warehouse microservice | Andrei | 3 hours | 2 days (PR #126) | Done (PR #126) |
| #95 Set up DHL microservice | Dari | 2 hours | 2 hours | Done (PR #117) |
| #96 Set up hong kong microservice | Ula | 2 hours | 3 hours (PR #100) | Done (PR #100) |
| #97 Set up PRINTZ microservice | Tyrone | 2 hours | about 2 hours (estimate, not logged) | Done (PR #125) |
| #98 improve sprint report | Lukas | 20 minutes | 30 minutes | Done (PR #104) |
| #110 control tower route setup | Dari | 2 hours | 3 hours | Done (PR #129) |
| #112 webshop route setup | Lukas | 4 hours | 2 hours | Done (PR #128) |
| #113 dhl route setup | Tyrone | 2 hours | 2 hours (PR #131) | Done (PR #131) |
| #114 printz routes setup | Tyrone | 2 hours | 2 hours (PR #130) | Done (PR #130) |
| #115 hong kong route setup | Ula | 2 hours | 5 hours (PR #116) | Done (PR #116) |
| #124 route testing workflow | Lukas | 30 minutes | about 30 minutes (estimate, not logged) | Done |
| #133 must-have user stories wiki | Dari | 4 hours | about 4 hours (estimate, not logged) | Done (no linked PR) |
| #134 US-001 — Set a re-order threshold per product | Dari | 15 minutes | about 15 minutes (estimate, not logged) | Done (no linked PR) |
| #135 US-002 — See the stock level of a product | Lukas | 10 minutes | 1 hour | Done (PR #196) |
| #136 US-003 — See the delivery time for the quantity I order | Lukas | 15 minutes | 1 hour | Done (PR #200) |
| #137 US-004 — Order a customized product | Lukas | 20 minutes | 1 hour | Done (PR #232, #203) |
| #138 US-005 — Order a pre-made product | Lukas | 10 minutes | 1 hour (PR #232); 1 hour (PR #203) | Done (PR #232, #203) |
| #139 US-006 — Order several products at once | Lukas | 15 minutes | 4 hours for all of PR #240 (shared by 5 issues) | Done (PR #240) |
| #140 US-007 — Register as a consumer or a business | Lukas | 20 minutes | 4 hours for all of PR #240 (shared by 5 issues) | Done (PR #240) |
| #141 US-008 — See the delivery time of my order | Lukas | 25 minutes | 4 hours for all of PR #240 (shared by 5 issues) | Done (PR #240) |
| #142 US-009 — See all open orders grouped by status | Ula | 10 minutes | 2 hours (PR #218) | Done (PR #218) |
| #143 US-010 — Receive production requests automatically | Unassigned | 10 minutes | about 10 minutes (estimate, not logged) | Done (no linked PR) |
| #144 US-011 — See all customization details | Dari | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #227) |
| #145 US-012 — Link a production order to its customer order and SKU | Ula | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #195) |
| #146 US-013 — View our active production orders | Unassigned | 20 minutes | about 20 minutes (estimate, not logged) | Done (no linked PR) |
| #147 US-014 — Produce B2B orders first | Tyrone | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #252) |
| #148 US-015 — Receive purchase orders digitally | Ula | 20 minutes | 20 minutes (PR #219) | Done (PR #219) |
| #149 US-016 — Record and send the status of a purchase order | Ula | 30 minutes | 30 minutes (PR #220) | Done (PR #220) |
| #150 US-017 — See all purchase orders and their statuses in the Hong Kong s | Tyrone | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #197) |
| #151 US-018 — Calculate the expected arrival of a purchase order | Ula | 15 minutes | 40 minutes (PR #221) | Done (PR #221) |
| #152 US-019 — Report an exception on a purchase order | Ula | 20 minutes | 2 hours (PR #229) | Done (PR #229) |
| #153 US-020 — See supplier exceptions in the Control Tower | Tyrone | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #235) |
| #154 US-021 — Send inbound shipment details from Hong Kong to DHL | Dari | 25 minutes | about 25 minutes (estimate, not logged) | Done (no linked PR) |
| #155 US-022 — Send blank-item shipment details from the warehouse to DHL | Dari | 20 minutes | about 20 minutes (estimate, not logged) | Done (no linked PR) |
| #156 US-023 — Send customer shipment details from PRINTZ to DHL | Dari | 20 minutes | about 20 minutes (estimate, not logged) | Done (no linked PR) |
| #157 US-024 — Send real-time transport status updates | Dari | 35 minutes | about 35 minutes (estimate, not logged) | Done (PR #224) |
| #158 US-025 — Add delays to the expected delivery time | Andrei | 10 minutes | 1 hour (PR #201) | Done (PR #201) |
| #159 US-026 — Get an alert when an order is delayed | Ula | 1 hour | 15 minutes (PR #260) | Done (PR #260) |
| #160 US-027 — Get a new task when an order is delayed | Andrei | 20 minutes | 30 minutes (PR #222) | Done (PR #222) |
| #161 US-028 — See orders in transit | Dari | 15 minutes | about 15 minutes (estimate, not logged) | Done (PR #226) |
| #162 US-029 — Update the production status of an order | Tyrone | 15 minutes | about 15 minutes (estimate, not logged) | Done (PR #230) |
| #163 US-030 — Record the estimated completion date | Unassigned | 20 minutes | about 20 minutes (estimate, not logged) | Done (no linked PR) |
| #164 US-031 — See sales trends per product | Tyrone | 15 minutes | about 15 minutes (estimate, not logged) | Done (PR #204) |
| #165 US-032 — Identify dead stock | Ula | 10 minutes | 15 minutes (PR #264) | Done (PR #264) |
| #166 US-033 — Send order details to the warehouse | Andrei | 10 minutes | 35 minutes (PR #223) | Done (PR #223) |
| #167 US-034 — Send stock changes to the Control Tower | Andrei | 20 minutes | about 20 minutes (estimate, not logged) | Done (no linked PR) |
| #168 US-035 — Start the right flow after a stock change | Dari | 25 minutes | about 25 minutes (estimate, not logged) | Done (PR #190) |
| #169 US-036 — Get a task when stock crosses the threshold | Andrei | 20 minutes | about 20 minutes (estimate, not logged) | Open |
| #170 US-037 — Confirm reception of a purchase order at the warehouse | Andrei | 15 minutes | 3 hours (PR #243) | Done (PR #243) |
| #171 US-038 — Send preparation updates from the warehouse | Andrei | 20 minutes | 7 hours (PR #199) | Done (PR #199) |
| #172 US-039 — Know when blank items are on their way to PRINTZ | Tyrone | 20 minutes | about 20 minutes (estimate, not logged) | Done (PR #192) |
| #173 US-040 — Confirm reception of blank items at PRINTZ | Tyrone | 30 minutes | about 30 minutes (estimate, not logged) | Done (PR #193) |
| #174 US-042 — Get the latest order status from the Control Tower | Lukas | 10 minutes | 4 hours for all of PR #240 (shared by 5 issues) | Done (PR #240) |
| #175 Control tower frontend | Ula | 1 hour | 1 hour (PR #183) | Done (PR #183) |
| #176 Webshop frontend | Ula | 1 hour | 20 minutes (PR #184) | Done (PR #184) |
| #177 US-041 — Keep track of who owns an order | Dari | 1 hour | about 1 hour (estimate, not logged) | Done (PR #202) |
| #178 Warehourse frontend | Ula | 20 minutes | 20 minutes (PR #185) | Done (PR #185) |
| #179 DHL frontend | Ula | 10 minutes | 15 minutes (PR #186) | Done (PR #186) |
| #180 PRINTZ frontend | Ula | 20 minutes | 15 minutes (PR #187) | Done (PR #187) |
| #181 Hong Kong company frontend | Ula | 20 minutes | 15 minutes (PR #188) | Done (PR #188) |
| #205 wire frontends to backends | Dari | 1 hour | about 1 hour (estimate, not logged) | Done (PRs #206–#210, no "Closes") |
| #211 make all servers start up with 1 command | Dari | 10 minutes | about 10 minutes (estimate, not logged) | Done (PR #212, no "Closes") |
| #213 dhl checklist | Dari | 2 hours | 2 hours | Done (PR #224) |
| #214 hong kong checklist | Ula | 2 hours | 30 minutes (PR #233) | Done (PR #233) |
| #215 printz checklist | Tyrone | 2 hours | about 2 hours (estimate, not logged) | Done (PR #231) |
| #216 warehouse checklist | Andrei | 2 hours | 2 hours (PR #225) | Done (PR #225) |
| #217 webshop checklist | Lukas | 2 hours | 4 hours for all of PR #240 (shared by 5 issues) | Done (PR #240) |
| #244 test basic order flow | Unassigned (PR by Lukas) | Not set | 30 minutes (PR #248) | Done (PR #248) |
| #245 test reorder flow | Unassigned (PR by Lukas) | Not set | 30 minutes (PR #249) | Done (PR #249) |
| #246 test exception flows | Unassigned (PR by Lukas) | Not set | 30 minutes (PR #250) | Done (PR #250) |
| #247 test return flow | Tyrone | Not set | Not started | Open |

Note: estimated hours come from the "Estimated time" field of each issue. Spent hours come from the "Time taken" field of the issue (10 of the 73 issues) or, when that is empty, from the time the merged pull request gives in its description, as agreed in the sprint 1 retrospective (for example "This took 30min." on #248); the pull request is named next to the time. When one pull request closes several issues, its time is for all of them together. When neither the issue nor its pull request gives a time, the estimated time is shown, marked "(estimate, not logged)".

Open at the end of sprint 2:

- US-036 Get a task when stock crosses the threshold (#169)
- Test return flow (#247) is open; the issue marks it as the last test and optional.
- Some issues were closed without a pull request that says "Closes #…" (for example #134, #143, #146, #154 – #156, #163, #167). Their work was done in other pull requests, so the link between issue and pull request is missing.
- `dev` has not been merged into `main` yet (PR #265 is open), so release v1.0.2 on `main` does not contain the sprint 2 work.

## Retrospective summary

The retrospective was held on 12-12-2026. Every student wrote a start, stop and keep for the team and for themselves. The full notes are on the wiki page "Retrospective Summaries".

|                 | Individual | | | Team | | |
| --------------- | ---------- | --- | --- | ---- | --- | --- |
| **Team Member** | Start | Stop | Keep | Start | Stop | Keep |
| Lukas | Paying more attention to what the code does | Browsing the internet while reviewing PRs and writing code | Working on the project every day to keep the rhythm going | Writing SSKs on time | Nothing comes to mind | Having daily standups |
| Tyrone | Writing "Closes \#x" in every PR so issues close automatically | Stops have already been said by other team members | Detailed reviews that request changes before approving | Celebrating completed milestones | Forgetting to update task statuses | Supporting each other |
| Andrei | Checking the user story's criteria before I start, so I build exactly what's asked | Approving PRs without testing them myself | Testing the whole app, not just my part. Doing my tasks on time. Reviewing and testing other people's PRs. Helping with merge conflicts | Testing everything together earlier, not the day before the demo. Merging PRs more often so there are fewer conflicts. Replying faster when someone's waiting on a review or needs help. Preparing before the presentation so we don't panic while looking over files | Having too many PRs open at the same time | Reviewing each other's PRs properly. Helping each other when something breaks |
| Darina | Giving my availability earlier if possible | Procrastinating making issues | Keeping the process organized as much as possible | Telling each other when we're available | Making PRs without issues | Working together so well and helping each other |
| Ula | Splitting my work into smaller pull requests | Putting too much in one pull request and approving before I've tested everything | Leaving comments on pull requests, testing the flows myself, and taking care of the release | Merging pull requests earlier so they don't pile up before the demo, and setting a date after which we only fix bugs | Making big pull requests that cause conflicts for others | Clear pull request descriptions, reviewers testing the code themselves, testing the full flows, running the order flow together before the demo, and making a release after every demo |

## Test (for sprint 2 and 3 only)

Summary of the test: at the end of the sprint the four main flows of the event flow were tested end to end, each in its own issue. The whole system was started in Docker and every step was followed through the portals and the Control Tower. Every problem found was fixed in the same pull request, with unit tests for the fix:

- Basic order flow (#244, PR #248): tested in Docker from placing an order to the customer confirming it. Fixed among others: PRINTZ refused DHL's "Received" on a new order, so the order stayed with DHL in the Control Tower; the warehouse did not report "Received" for an order that waits for stock; every Control Tower page now refreshes every 5 seconds.
- Re-order flow (#245, PR #249): fixed among others: old purchase orders stayed behind after a restart, DHL's status on the Hong Kong route did not reach the purchase order, the warehouse could confirm a reception before DHL delivered it, and Hong Kong shipments weighed 250 kg instead of 250 g per product. Not fixed yet: a short order reorders the full amount, not only what is missing (open team question).
- Exception flows (#246, PR #250): fixed among others: delays from Hong Kong and DHL now move the order's date and create a task, every delay is saved with its reason, customers get one email per date change, and a delay can no longer count twice.
- Return flow (#247): not tested yet.

The unit tests (Jest for the backend services, Vitest smoke tests for the portals) run in GitHub Actions on every push and pull request, next to the set-up workflow that installs, lints and builds every service.

| Field | Value |
| ----- | ----- |
| Start | Testing everything together earlier, not the day before the demo, and setting a date after which we only fix bugs (Andrei, Ula) |
| Stop  | Approving pull requests without testing them yourself (Andrei, Ula) |
| Keep  | Reviewers testing the code themselves, testing the full flows, and running the order flow together before the demo (Andrei, Ula) |

## Demo

Demo 2 was given to Mike on 14-12-2026. His feedback, and the issue the team made for each point:

### Control Tower

- The Control Tower is only for viewing. It shows what is happening in the supply chain; the work itself is done in each organisation's own portal.
- The activity log should be higher on the page, not at the bottom (#267, PR #275).
- The "late" label disrupts the KPIs. Everyone knows the orders in the demo will be delayed, but every one of them is flagged as late. Show "Projected late" for an order that is expected to be late but is not late yet (#268).
- A status category that has orders in it means work is being done; it should not count as a KPI that is not met (#268).
- Add a status for an order that is ready to be picked up (#269).
- The dashboard shows one order and one supply chain at a time. Mike wants all orders and the whole supply chain in one overview, for example how many shipments are on their way, not only one (#270, PR #277).
- Show the shipment status in red, yellow and green (#270, PR #277).
- Change the wording of the titles in the Control Tower, for example the warehouse "tasks" (#259).

### Webshop

- Add an image to each product.

Dari turns the remaining notes into issues (#255).

What the demo 1 feedback asked for, and what was done in sprint 2:

- Separate frontends per organisation: every organisation now has its own portal and backend service (issues #175 – #181, #92 – #97), and the portals were restyled as dashboards (PRs #242, #251).
- Box sizes S, M and L for DHL: DHL parcels get a standard box or pallet size from the number of products (PRs #249, #250).
- Each organisation its own order number: PRINTZ has its own order number, linked to the GIFTS-4-U order (US-012, PR #195); purchase orders are shown as PO-… (PR #249).

## Design documentation

### Use Case Specification

Chosen use case: Order Custom Product, the same as in sprint 1, because its business rule B3 (B2B before B2C) was built this sprint. Source: products/use-case-specifications/order-custom-product-use-case.md. What changed from design to code:

- B3 / FR48: B2B production orders are listed before B2C orders with the same status at PRINTZ, then by order date, and waiting B2B orders take arriving warehouse stock first (US-014, PR #252).
- B4: an order keeps the customer's type (B2B or B2C) from the moment it is placed, also when the account changes later (US-007).
- B5: an order without enough stock is still accepted; the part waits for the purchase order and the delivery time includes the restock time (US-003, US-026).

### Dataflow Diagram

Every organisation now has its own level 0 DFD, with its system as the single process and the other organisations as external entities (PR #236, issue #101). The Mermaid sources are in products/dataflow-diagrams/ (README.md lists all six). The level 0 DFD of the whole system from sprint 1 is still in products/UCV DFD.png.

#### GIFTS-4-U Control Tower

![Level 0 DFD Control Tower](../dataflow-diagrams/control-tower.png)

#### GIFTS-4-U Warehouse

![Level 0 DFD Warehouse](../dataflow-diagrams/warehouse.png)

#### Webshop

![Level 0 DFD Webshop](../dataflow-diagrams/webshop.png)

#### Hong Kong Novelty Goods

![Level 0 DFD Hong Kong Novelty Goods](../dataflow-diagrams/hong-kong.png)

#### PRINTZ

![Level 0 DFD PRINTZ](../dataflow-diagrams/printz.png)

#### DHL

![Level 0 DFD DHL](../dataflow-diagrams/dhl.png)

### API specification and Message(s)

The messages between the services follow the logical data objects in products/logical-data-objects/ (sprint 1). All services answer in the same format, `{ meta, data }` on success and `{ meta, error: { message } }` on failure, and all calls go through the API gateway (PR #189). Each service's README describes its routes. A Swagger/OpenAPI specification (issue #23) has not been written yet.

The logical data object of each service shows the message it sends and receives: `Meta` with the request details and `Data` with the order, status, stock or task. A `*` marks an entity that can appear more than once. The images are rendered from the Mermaid sources in products/logical-data-objects/. The webshop has no logical data object (it was removed in sprint 1, see sprint report 1).

#### GIFTS-4-U Control Tower

![Logical data object Control Tower](../logical-data-objects/control-tower.png)

#### GIFTS-4-U Warehouse

![Logical data object Warehouse](../logical-data-objects/warehouse.png)

#### Hong Kong Novelty Goods

![Logical data object Hong Kong Novelty Goods](../logical-data-objects/hong-kong.png)

#### PRINTZ

![Logical data object PRINTZ](../logical-data-objects/printz.png)

#### DHL

![Logical data object DHL](../logical-data-objects/dhl.png)

### Release

No release was made in sprint 2 yet. Releases v1.0.1 and v1.0.2 (04-12-2026, on `main`) added the wireflows, the prototype and the final sprint 1 report to the Demo 1 release (PR #118). The sprint 2 work is on `dev`; PR #265 brings it to `main`, after which the Demo 2 release can be tagged.

### Pull request

Every student should code. This table relates each pull request to its GitHub issue and to a task above. When an issue is finished, a pull request is created and one of the other students reviews it and either rejects or accepts it. Every sprint, each student should make at least two pull requests. Merged pull requests in sprint 2: Ula 20, Dari 19, Lukas 14, Tyrone 12, Andrei 8.

| Nr | Issue | Task | Responsible | Reviewed |
|---|---|---|---|---|
| #100 | #96 | Set up hong kong microservice | Ula | Dari (merged) |
| #103 | #92 | control tower backend setup | Dari | Lukas (merged) |
| #104 | #98 | Move and edit sprint-report-1 | Lukas | Tyrone (merged) |
| #105 | #97 | Set up PRINTZ microservice (#97) | Tyrone | Dari, Lukas (closed without merging) |
| #106 | No issue | Feature/webshop backend | Lukas | No review (closed without merging) |
| #107 | No issue | Fix spelling error in UCS directory | Lukas | Ula (merged) |
| #108 | #93 | Feature/webshop backend | Lukas | Dari, Tyrone (closed without merging) |
| #109 | #94 | Implemented the Warehouse Microservice | Andrei | Dari, Tyrone (closed without merging) |
| #116 | #115 | Feature/115 hong kong routes | Ula | Dari (merged) |
| #117 | #95 | Feature/95 dhl backend setup | Dari | Ula, Lukas (merged) |
| #118 | #87 | Add wireflows and prototype to the Demo 1 release | Ula | Dari (merged, into `main`) |
| #119 | No issue | Add final sprint 1 report to the Demo 1 release | Ula | Dari (closed without merging, into `main`) |
| #120 | No issue | Add wireflows and prototype to the Demo 1 release | Ula | Dari (closed without merging) |
| #121 | No issue | Hotfix/v1.0.2 | Ula | Dari (closed without merging) |
| #122 | No issue | Feature/webshop microservice | Lukas | No review (closed without merging, into `main`) |
| #123 | #93 | Feature/webshop microservice | Lukas | Dari (merged) |
| #125 | #97 | Set up PRINTZ microservice (#97) | Tyrone | Dari (merged) |
| #126 | #94 | Feature/94 warehouse microservice | Andrei | Lukas (merged) |
| #127 | #112 | Create webshop services and routes | Lukas | No review (closed without merging) |
| #128 | #112 | Create routes and services for webshop-service | Lukas | Ula (merged) |
| #129 | #110 | Feature/110 control tower route setup | Dari | Lukas (merged) |
| #130 | #114 | Add basic printz routes and OrderService (#114) | Tyrone | Lukas (merged) |
| #131 | #113 | Add basic DHL routes and OrderService (#113) | Tyrone | Andrei, Lukas (merged) |
| #132 | #111 | Added routes for the warehouse | Andrei | Lukas (merged) |
| #183 | #175 | Feature/175 control tower frontend | Ula | Dari (merged) |
| #184 | #176 | Feature/176 webshop frontend | Ula | Dari (merged) |
| #185 | #178 | Feature/178 warehouse frontend | Ula | Dari (merged) |
| #186 | #179 | Feature/179 dhl frontend | Ula | Dari (merged) |
| #187 | #180 | Feature/180 printz frontend | Ula | Dari (merged) |
| #188 | #181 | Feature/181 hong kong frontend | Ula | Dari (merged) |
| #189 | #182 | Make everything go through gateway | Lukas | Ula (merged) |
| #190 | #168 | feature/168-trigger-flows-on-stock-change | Dari | Andrei, Ula (merged) |
| #191 | #171 | Feature/171-warehouse-preparation-updates | Andrei | No review (closed without merging) |
| #192 | #172 | Ship blank items from the warehouse to PRINTZ via DHL (#172) | Tyrone | Andrei, Dari, Lukas (merged) |
| #193 | #173 | Feature/173 us 040 confirm reception printz | Tyrone | Andrei, Dari, Ula (merged) |
| #194 | No issue | fixed gitignores | Dari | Ula, Lukas (merged) |
| #195 | #145 | Feature/145 link production orders | Ula | Dari (merged) |
| #196 | #135 | Feature/135 webshop stock level | Lukas | Dari (merged) |
| #197 | #150 | Show all Hong Kong purchase orders and flag late ones (#150) | Tyrone | Ula, Lukas (merged) |
| #198 | #171 | Feature/171-warehouse-preparation-updates | Andrei | No review (closed without merging) |
| #199 | #171 | Feature/171-warehouse-preparation-updates | Andrei | Dari (merged) |
| #200 | #136 | Feature/136 delivery time webshop | Lukas | Dari (merged) |
| #201 | #158 | Feature/158-delivery-time-delay | Andrei | Dari (merged) |
| #202 | #177 | Feature/177-track-order-owner | Dari | Andrei (merged) |
| #203 | #137, #138 | Feature/137 order custom product | Lukas | Dari (merged) |
| #204 | #164 | Add sales trends per product (#164) | Tyrone | Dari (merged) |
| #206 | No issue | wired dhl frontend to backend | Dari | Ula (merged) |
| #207 | No issue | wired hong kong frontend and backend | Dari | Ula (merged) |
| #208 | No issue | printz backend wired to frontend | Dari | Ula (merged) |
| #209 | No issue | wired the warehouse fronend to backend | Dari | Ula (merged) |
| #210 | No issue | wired control tower frontend to backend | Dari | Ula (merged) |
| #212 | No issue | one-line setup command | Dari | Ula (merged) |
| #218 | #142 | Feature/142 orders by status | Ula | Andrei (merged) |
| #219 | #148 | Feature/148 receive purchase orders | Ula | Andrei (merged) |
| #220 | #149 | Feature/149 purchase order status | Ula | Andrei, Dari (merged) |
| #221 | #151 | Feature/151 expected arrival | Ula | Andrei, Dari (merged) |
| #222 | #160 | feature/160-task-when-delayed | Andrei | Ula (merged) |
| #223 | #166 | feature/166-order-parts | Andrei | Lukas (merged) |
| #224 | #157, #213 | Feature/213 dhl basic checklist | Dari | Andrei (merged) |
| #225 | #216 | feature/216-warehouse-checklist | Andrei | Ula (merged) |
| #226 | #161 | fixed dhl page in control tower | Dari | Ula (merged) |
| #227 | #144 | added missing customization details to printz frontend | Dari | Andrei (merged) |
| #228 | No issue | Webshop to warehouse | Lukas | No review (closed without merging) |
| #229 | #152 | Feature/152 report exception | Ula | Andrei (merged) |
| #230 | #162 | Feature/162 us 029 production status | Tyrone | Lukas (merged) |
| #231 | #215 | Feature/215 printz checklist | Tyrone | Lukas (merged) |
| #232 | #137, #138 | Feature/137 order custom product 2 | Lukas | Dari (merged) |
| #233 | #214 | Feature/214 hong kong checklist | Ula | Andrei (merged) |
| #234 | No issue | Feature/webshop to control tower | Lukas | Andrei, Ula (merged) |
| #235 | #153 | Feature/153 us 020 supplier exceptions | Tyrone | Ula (merged) |
| #236 | #101 | Add a Level 0 dataflow diagram for every organisation (#101) | Tyrone | Dari, Ula (merged) |
| #237 | No issue | added fragile column to the warehouse products | Dari | Ula (merged) |
| #238 | No issue | added fragile field to hong kong stock | Dari | Ula (merged) |
| #239 | No issue | warehouse-printz now passes fragile tags | Dari | Ula (merged) |
| #240 | #139, #140, #141, #174, #217 | feature/webshop-checklist (among other things) | Lukas | Dari (merged) |
| #241 | No issue | handled setting the thresholds and fixed a purchase order edge case | Dari | Ula (merged) |
| #242 | No issue | Restyle the Control Tower as a soft, card-based dashboard | Ula | Dari (merged) |
| #243 | #170 | Feature/170 confirm purchase order reception | Andrei | Dari, Ula (merged) |
| #248 | #244 | Fix/244 test basic order flow | Lukas | Andrei, Ula (merged) |
| #249 | #245 | fix/245 test reorder flow | Lukas | Andrei, Dari, Ula (merged) |
| #250 | #246 | Fix/246 test exception flows | Lukas | Ula, Tyrone (merged) |
| #251 | No issue | Restyle the Hong Kong, warehouse, DHL and PRINTZ portals as dashboards | Ula | Andrei (merged) |
| #252 | #147 | Produce B2B orders first (US-014) | Tyrone | Andrei (changes requested, then approved; merged) |
| #260 | #159 | Alert the Control Tower when an order is delayed | Ula | Andrei (merged) |
| #264 | #165 | Show the dead stock on the Control Tower dashboard | Ula | Andrei (merged) |
| #265 | No issue | pushing latest dev to main | Ula | Andrei (open, into `main`) |
