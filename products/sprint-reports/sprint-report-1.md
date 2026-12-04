# Sprint 1 – report

| Field      | Value                                                                                                                                                             |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start date | 16-11-2026                                                                                                                                                        |
| End date   | 29-11-2026                                                                                                                                                        |
| Sprint #   | 1                                                                                                                                                                 |
| Group      | Group 1 (GitHub: fork-around-and-find-out)                                                                                                                        |
| Students   | Lukas (LukasBooCode)<br>Dari (DariMasu)<br>Ula (gedvula)<br>Andries (Andrei-Cristiann)<br>Tyrone (Tyrone123457890)                                                |
| Topic      | GIFTS-4-U supply chain Control Tower: one platform connecting the webshop, warehouse, Hong Kong Novelty Goods (supplier), PRINTZ (production) and DHL (transport) |

## Related System requirements (sprint backlog)

Sprint 1 was the analysis and design sprint. The requirements list (55 FRs, 16 NFRs) was written and validated with the client. The use cases modelled this sprint cover these requirements:

- FR19 – Customers can order customizable products (size, letters, colours)
- FR23 / FR24 – Delivery time and warehouse stock level shown per product in the webshop
- FR27 – Multiple products in one order
- FR34 / FR35 – Production request with all customization details sent to PRINTZ automatically
- FR48 – B2B production orders get priority over B2C orders
- FR5 – Task for the Control Tower when there is not enough stock for an order
- FR6 / FR7 / FR12 – Reorder threshold per product, automatic reorder, purchase order to Hong Kong
- FR31 / FR32 / FR33 – Supplier can/cannot fulfil, expected arrival (2 weeks + delay), all-or-nothing shipping
- FR25 / FR26 – Customers confirm an order arrived or report a problem in the webshop
- NFR1, NFR2, NFR3, NFR15 – Email alerts for B2B issues, unique SKUs, dispatch within 5 working days, microservice architecture

## Tasks

| Task | Assignee | Estimated hours | Spend hours | Progress |
|---|---|---|---|---|
| #3 Requirements list | Dari, Ula, Lukas, Tyrone | 8 | Not logged | Done (PR #11) |
| #10 Prepare requirements list for review | Dari | 2 | Not logged | Done |
| #4 Persona sheet (Gifts-4-U owner) | Andries | 3 | Not logged | Done (PR #6) |
| #7 Journey map (CEO) | Andries | 4 | Not logged | Done (PR #14) |
| #9 Use case diagram | Lukas | 3 | Not logged | Done (PR #12) |
| #8 DFD level 0 | Tyrone | 3 | Not logged | Done (PR #41) |
| #16 Use case specifications (3) | Lukas | 6 | Not logged | Done (PRs #26, #27, #28) |
| #17 Activity diagrams (3) | Lukas | 5 | Not logged | Done (PRs #31, #32, #34) |
| #15 ERD (whole system) | Dari | 5 | Not logged | Done (PR #33) |
| #24 Component diagram | Dari | 3 | Not logged | Done (PR #56) |
| #22 API message designs (LDOs) | Dari | 5 | Not logged | Done (PRs #35–#38, #40, #64) |
| #19 UXD testing plan | Ula, Tyrone | 3 | Not logged | Done (PR #50, updated in PR #90) |
| #18 Wireframes | Andries | 4 | Not logged | Done (PR #67) |
| #20 Wireflows | Ula, Andries | 4 | Not logged | Done (PR #88, merged into `dev`) |
| #21 High-fidelity prototype | Ula, Andries | 8 | Not logged | In review (PR #89, approved, not merged) |
| #23 API specifications (Swagger) | Unassigned | 6 | Not logged | To do (no milestone) |
| #54 User story backlog | Lukas | 4 | Not logged | Done (PR #63, 143 user stories) |
| #77 Add user stories to backlog | Dari | Not set | Not logged | Done (issues #78–#86) |
| #5 Invite Mike to organization | Ula, Lukas | 0.1 | Not logged | Done |
| #44 Enable repository wiki | Lukas | 0.1 | Not logged | Done |
| #45 Adapt issue templates | Lukas | 0.1 | Not logged | Done (PR #48) |
| #46 Choose a development pipeline (wiki) | Tyrone | 0.3 | Not logged | Done (wiki page "CIN development pipeline") |
| #47 Trigger build on push | Dari | 0.5 | Not logged | Done (PR #69, backend set-up workflow) |
| #49 Inform developers on build fail | Dari | 0.5 | Not logged | Done (issue closed 25-11, no separate PR) |
| #76 Wiki for backend setup workflow | Dari | 2 | Not logged | Done (wiki page "Backend setup checks") |
| #51 Unit tests (wiki) | Lukas | 1 | Not logged | Done (PR #72, wiki page "Tests") |
| #52 Using pull requests (wiki) | Tyrone | 1 | Not logged | Done (wiki page "Using pull requests") |
| #53 Branching model (wiki) | Ula | 2 | Not logged | Done (wiki page "Branching model") |
| #55 Sprint report 1 | Tyrone | 5 | Not logged | Done (PR #71) |
| #60 Update project risks | Lukas | 0.25 | Not logged | Done |
| #61 Update requirements priority | Dari | 1 | Not logged | Done (PR #68) |
| #62 Review pull requests | Lukas | 1 | Not logged | Done |
| #65 Update and correction (use case diagram) | Lukas | 1.5 | Not logged | Done (PR #73) |
| #66 Update and correction UML component diagram | Dari | 0.25 | 0.25 | Done (PR #56) |
| #74 Prepare for retro 1 | Lukas, Dari, Ula, Andries, Tyrone | Not set | Not logged | Done |
| #75 Compile retro prep | Lukas | Not set | Not logged | Done (wiki page "Retrospective Summaries") |
| #87 Create release v1.0 for demo 1 | Ula | 0.25 | Not logged | In progress (release v1.0 published 26-11, issue still open) |

Note: estimated hours for issues created from 23-11 come from the "Estimated time" field in GitHub; the other estimates were made for this report. Spent hours were not logged on the issues during sprint 1 (only #66 has a "Time taken"), so they are marked "Not logged". From sprint 2 every issue gets its spent hours in the "Time taken" field (see the retrospective).

Open at the end of sprint 1:

- The high-fidelity prototype (PR #89, issue #21) is approved by Dari and Tyrone but not merged yet.
- The wireflows (PR #88) are merged into `dev`, but `dev` has not been merged into `main`. So `main` and release v1.0 do not contain the wireflows or the prototype, although the v1.0 release notes list them.
- Release v1.0 was tagged on `main` (merge of PR #72, 26-11) without the `release/v1.0` branch described in issue #87 and the branching model; issue #87 is still open.
- PR #90 (UXD testing plan update) was merged into `main`, while the wiki ("Using pull requests") says pull requests go into `dev`.
- The webshop LDO (PR #36) is no longer on `main`: it was deleted as a duplicate in commit 1536d6b, but no other file has its content.
- The API specifications (#23) are not started and have no milestone or assignee.
- The user story issues #78–#86 have no milestone or assignee yet; they are input for the sprint 2 planning.
- Mike's demo feedback (see Demo) still has to be turned into issues for sprint 2.

## Retrospective summary

The retrospective was held on 27-11-2026. Every student wrote a start, stop and keep for the team and for themselves (issue #74); Lukas compiled them (issue #75). The full notes are on the wiki page "Retrospective Summaries".

|                 | Individual                                                                              |                                                                                                                                                                                                                                                    |                                                                                                                                                                                    | Team                                                                                                                                                                                                                |                                                                            |                                                                                                                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Team Member** | Start                                                                                   | Stop                                                                                                                                                                                                                                               | Keep                                                                                                                                                                               | Start                                                                                                                                                                                                               | Stop                                                                       | Keep                                                                                                                                                                                                              |
| Andrei          | Beginning each task on the day it is assigned, even with a short first working session. | Postponing tasks until late in the sprint. Example: the wireflows started about three days later than planned and the journey map took 3 whole days of reviewing because of my tendencies to do them late in the evening after revising for resit. | Delivering a large amount of work in a short time once focused. For example: I completed one wireflow and three wireframes in one day, and finished the remaining wireflows today. | Before building the wireflows for example, check which screens already exist in the wireframes and which are missing by consoling the whole team instead so that we can get as much input as possible               | Nothing really that can come to mind                                       | Responding quickly when someone asks for help. Questions about tasks and reviews were answered promptly. (Darina also asks who wants to take each task, so no one is assigned work against their will)            |
| Darina          | asking people which tasks theyd like to take more often                                 | expecting people to immediately see my vision                                                                                                                                                                                                      | tracking lmao                                                                                                                                                                      | communicating busy/unavailable periods early + if youre just not feeling great                                                                                                                                      | idk                                                                        | contributing to the whole                                                                                                                                                                                         |
| Lukas           | Writing Retrospective Start-Stop-Keeps                                                  | Zoning out and not starting standups verbally                                                                                                                                                                                                      | Working diligently                                                                                                                                                                 | Properly naming branches according to branching model, and naming the amount of time something took in the PR-description                                                                                           | Being late. Sleeping in.                                                   | Working hard                                                                                                                                                                                                      |
| Tyrone          | Writing "Closes \#x" in every PR so issues close automatically                          | Stops have already been said by other team members                                                                                                                                                                                                 | Detailed reviews that request changes before approving                                                                                                                             | Properly naming branches according to branching model, and naming the amount of time something took in the PR-description                                                                                           | Being late. Sleeping in.                                                   | Working hard                                                                                                                                                                                                      |
| Ula             | plan my work, save time, and stay on track.                                             | being late                                                                                                                                                                                                                                         | helping others and asking questions                                                                                                                                                | Allocate more time for sprint planning , teambuilding moment once per sprint, prepare sprint planning by reading RR etc. Team coach guides the standup in a way that everyone gets a chance to share their opinion. | Reviewing all the work during the standup, sprint planning during the week | Consistent daily standups , clear communication standards through Discord & Teams, clear agreements on availability, planning meetings at the start of the sprint, staying positive, being honest to each other . |

## Test (for sprint 2 and 3 only)

Summary of the test: not applicable, testing starts in sprint 2. The test set-up is ready: two example Jest unit tests in `code/backend/control-tower-service` run in GitHub Actions on every push and pull request (Node 22 and 24, PR #72), next to the backend set-up workflow that installs, lints and builds the services (PR #69). How to run them is on the wiki page "Tests".

| Field | Value                       |
| ----- | --------------------------- |
| Start | Not applicable for sprint 1 |
| Stop  | Not applicable for sprint 1 |
| Keep  | Not applicable for sprint 1 |

## Demo

### Critiques on the Application
* You need to properly separate the Control Tower(, Warehouse), DHL, Webshop, Customer, Hong Kong Novelty Goods Inc. and PRINTZ frontends visually.
    * Get the different logos for the organizations in the frontends, as this will help differentiate between DHL and GIFTS-4-U for example
    * Use different color themes to differentiate between frontends (also related to branding, for example DHL uses predominantly red, yellow, black and white frequently)
    * Needless to say, this also means to separate the backends out: separate servers, webservers, microservices, etc.
    * Mike’s critique (verbatim): "Where the hell are we? It looked like the demo is all part of the control tower even though it isn’t -- we're clearly looking at different views."
    * Mike’s critique (verbatim): "Are we in DHL? Aren’t we in DHL?"
    * Mike’s critique (verbatim): "Get a brand logo on there -- 'hey, now we can see it’s DHL; Hey, now we can see it’s GIFTS-4-U'"
* Make sure to respect and use Nielsen’s Heuristics in the frontend
    * I anticipate that Mike is going to ask us questions about our UXD so we should be able to defend our UXD choices and cite a handful of Nielsen's Heuristics when doing so

### Critiques on the Prototype itself
* Mike's critique (verbatim): "How do we know what the scenario is while the scenario is running? It’s nice to simulate a situation, but it’s difficult for Fiona to see what the scenario is since she’ll have to remember the scenario description."
* Mike's critique (verbatim): "The screen where you can see the different scenarios is titled “Control Tower” even though it isn’t. The demo should’ve started with “this is our demo, here are six scenarios, click on the “Start” button to get taken through a scenario."
* Notification positions are inconsistent – some of the are in the top and the bottom.

### Requested Edits/Additions to our Requirements
* DHL uses three standard sizes for boxes: S, M and L. A DHL Order will have this information. It should be in there, but keep it as simple as possible.
* CEO (Fiona) wants to be able to contact each customer directly – via email and phone 
    * It seems our design already includes this but let's make sure we implement it too
* International DHL and Dutch DHL MUST be separated out. Staff will contact the international DHL for overseas shipping problems, whereas staff will contact the Dutch DHL for domestic shipping problems
    * Mike's critique (verbatim): "In DHL, I have to ring someone differently if there are problems internationally or if there are problems within the Netherlands"
* We most likely already have this, but I will mention it anyway since Mike emphasized it: EACH ORGANIZATION NEEDS ITS OWN ORDER NUMBER FOR A PARTICULAR ORDER. If GIFTS-4-U sends 5 custom coffee cups to someone, then each organization will have its own order number that they assign to this order that they will use to refer to the same order.
    * GIFTS-4-U Webshop might have an order number like "G4U23943851829" that they use to refer to the order
    * DHL might have an order number like "DHL1232S384890S" that they use to refer to the order when shipping it from GIFTS-4-U to PRINTZ
    * PRINTZ might have an order number like "PRZ8738545312848" that they use to refer to the the order
    * DHL might have an order number like "DHL26692647482S" that they use to refer to the order when shipping it from PRINTZ to the Customer (or back to the GIFTS-4-U Warehouse)
### Compliments (we know they'll like it if we keep/implement this)
* CEO (Fiona) enjoyed the colors in our six prototype scenarios

## Design documentation

### Use Case Specification

Chosen use case: Order Custom Product. It is the most complex use case of this sprint, because it connects the webshop, the warehouse and PRINTZ, and has B2B priority. Source: products/use-case-sepcifications/order-custom-product-use-case.md. Activity diagram: products/activity-diagrams/order-custom-product-activity-diagram.png.

| Field                       | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Use case name               | The Customer orders a Custom Product (FR19)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Actor(s)                    | Customer (Consumer or Business)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Summary description         | The Customer creates a custom gift in the GIFTS-4-U webshop by choosing a blank product (e.g. a white mug or teddy bear) and specifying its size, letters and colors, then places the order after checking the stock level and estimated delivery time. The system automatically sends a production request with all customization details to PRINTZ. The use case covers three decision points: whether the blank item is in stock, whether PRINTZ accepts the customization details, and whether the order is a B2B order that moves ahead in the production queue.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Priority                    | Must-Have                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Status                      | Uncommenced                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Pre-condition               | The Customer is logged in to a GIFTS-4-U webshop account registered as either Consumer or Business (see Create Account).<br>The product is offered in the webshop as a customizable item, with its size, letter and color options defined.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Post-condition              | The order is recorded with all customization details, and the Customer has received an order confirmation with the order number and estimated delivery time.<br>PRINTZ has accepted a production request for each customized product in the order, queued with B2B orders ahead of B2C orders.<br>The blank items for the order are reserved in warehouse stock for shipment to PRINTZ, or a restocking task is on the staff task list.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Basic path                  | 1. The Customer opens a customizable product in the GIFTS-4-U webshop.<br>2. The system displays the product with its customization options for size, letters and colors (FR19), the number of blank items in stock in the warehouse (FR24), and an estimated delivery time based on supply chain factors such as stock levels and busy periods (FR23).<br>3. The Customer chooses the size, enters the letters, selects the colors and enters the quantity (FR19).<br>4. The Customer adds the customized product to the cart.<br>5. The Customer proceeds to checkout.<br>6. The system displays an order summary listing each product with its customization details and quantity, together with the estimated delivery time for the whole order (FR23, FR27).<br>7. The Customer confirms and places the order.<br>8. The system records the order and checks that the warehouse has enough blank items in stock for each customized product. Stock is available, so the system reserves the blank items for shipment to PRINTZ.<br>9. The system automatically sends a production request to PRINTZ for each customized product (FR34), containing all customization details (letters, colors, size), the product specification, the SKU and the order number (FR35).<br>10. The system identifies the order as B2C from the Customer's account type and adds the production request to the end of the PRINTZ production queue (B3).<br>11. The system shows the Customer an order confirmation with the order number and the estimated delivery time.<br>12. PRINTZ checks the customization details and accepts the production request. The use case ends.       |
| Alternative paths           | A1. Several products in one order (at step 4):<br>A1.1 The Customer continues shopping and repeats steps 1–4 for other customizable products, or adds pre-made products to the cart.<br>A1.2 All products in the cart are placed as one order (FR27). Continue at step 5.<br>A2. Blank item not in stock (at steps 2 and 8):<br>A2.1 At step 2, the system shows that the blank item is out of stock or low on stock (FR24) and displays a longer estimated delivery time that includes restocking (FR23). The Customer can still order the product.<br>A2.2 At step 8, the system finds that the warehouse does not have enough blank items to complete the order and automatically adds a restocking task to the GIFTS-4-U staff task list (FR5). For a B2B order it also sends an email alert (NFR1).<br>A2.3 The system includes the restocking time in the estimated delivery time (B5). Continue at step 9; the blank items are shipped to PRINTZ once they are back in stock, and the confirmation in step 11 shows the extended delivery time.<br>A3. B2B order (at step 10):<br>A3.1 The system identifies the order as B2B because the Customer's account is registered as Business (B4).<br>A3.2 The system places the production request ahead of all B2C requests in the PRINTZ production queue, behind any earlier B2B requests (FR48). Continue at step 11.<br>Exception path:<br>E1. Customization incomplete (at step 4):<br>E1.1 The Customer tries to add the product to the cart without specifying the size, letters or colors.<br>E1.2 The system highlights the missing fields and does not add the product to the cart (B1). Resume at step 3. |
| Business rules              | B1. A customized product can only be added to the cart once size, letters and colors are all specified, using only the options offered for that product.<br>B2. Each customized product in an order gets its own production request, linked to the order number and the product's SKU.<br>B3. B2B production requests are processed before B2C requests; requests of the same type are processed in order of arrival (FR48).<br>B4. An order is B2B or B2C according to the account type (Business or Consumer) the Customer chose when creating the account.<br>B5. When there are not enough blank items in stock, the order is still accepted, but the estimated delivery time must include the restocking time (FR5, FR23).<br>B6. A rejected production request is not produced until corrected customization details have been received (FR43, FR44).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Non-functional requirements | NFR1. The system shall send alerts about issues with B2B orders by email, such as a rejected production request or missing blank stock.<br>NFR2. The system shall identify every product by a unique, standardized SKU; the production request to PRINTZ refers to the blank item by its SKU.<br>NFR3. The warehouse shall dispatch an order within 5 working days of the order. In this use case it applies when the blank item is in stock (see B5).<br>NFR4. The system shall have an adjustable polling time for warehouse stock checks, so the stock level shown on the product page (FR24) stays current.<br>NFR7. The system shall show all dates and times in CET, including the delivery times shown to the Customer.<br>NFR9 / NFR10 / NFR11. A product title is at most 50 characters, a summary at most 100 characters and a product image at most 2 MB on the product page the Customer opens in step 1.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

### Dataflow Diagram

Data flow diagram of the Order Custom Product use case. Processes are numbered, data stores start with D, external entities are rectangles.

```mermaid
flowchart TB
    C[Customer]
    P[PRINTZ]
    S[GIFTS-4-U staff]
    D1[(D1 Products)]
    D2[(D2 Orders)]
    D3[(D3 Warehouse stock)]
    D4[(D4 Task list)]
    D5[(D5 Production queue)]

    P1((1. Show product<br/>and options))
    P2((2. Place order))
    P3((3. Check and<br/>reserve stock))
    P4((4. Send production<br/>request))
    P5((5. Create restock<br/>task))

    D1 -- product, options, SKU --> P1
    D3 -- stock level --> P1
    P1 -- options, stock, delivery time --> C
    C -- customization, quantity --> P2
    P2 -- order with customization --> D2
    P2 -- order confirmation --> C
    D2 -- order lines --> P3
    D3 -- stock level --> P3
    P3 -- reservation --> D3
    P3 -- not enough stock --> P5
    P5 -- restock task --> D4
    D4 -- open tasks --> S
    D2 -- order, account type --> P4
    P4 -- request, B2B before B2C --> D5
    P4 -- production request --> P
    P -- accepted / rejected --> P4
```

For context, the level 0 DFD of the whole system (products/UCV DFD.png, PR #41):

![Level 0 DFD](https://github.com/fork-around-and-find-out/uvc-group-1/blob/main/products/UCV%20DFD.png?raw=true)

### API specification and Message(s)

API message designs (logical data objects) are done as Mermaid diagrams for the control tower, DHL, Hong Kong, PRINTZ and warehouse in products/logical-data-objects/ (issue #22, PRs #35, #37, #38, #40, #64). The webshop LDO was merged in PR #36 but was removed again when Dari cleaned up a duplicate file (commit 1536d6b), so it is not in that folder. The API specifications (issue #23, Swagger) are not started yet.

### Release

Release v1.0 – Sprint 1 (Demo 1) was published by Ula on 26-11-2026 (tag `v1.0` on `main`, issue #87). It contains the analysis and design products, the backend skeleton with one microservice folder per organisation, the GitHub Actions workflows for build, lint and unit tests, and the wiki pages about the pipeline, pull requests and branching model. The wireflows and the prototype are listed in the release notes but are not in the tagged commit (see "Open at the end of sprint 1").

### Pull request

Every student should code. This table relates each pull request to its GitHub issue and to a task above. When an issue is finished, a pull request is created and one of the other students reviews it and either rejects or accepts it. Every sprint, each student should make at least two pull requests.

| Nr | Issue | Task | Responsible | Reviewed |
|---|---|---|---|---|
| #6 | #4 | Persona sheet | Andries | Dari (comments), Ula (approved) |
| #11 | #3 | Requirements document | Dari | No review on the PR |
| #12 | #9 | Use case diagram | Lukas | Dari (changes requested, then commented) |
| #14 | #7 | Journey map | Andries | Ula (comments), Lukas (approved) |
| #25 | #45 | Issue template: time fields | Lukas | No review |
| #26 | #16 | UCS Order custom product | Lukas | Dari (approved) |
| #27 | #16 | UCS Re-order stock | Lukas | Dari (approved) |
| #28 | #16 | UCS Customer confirms/reports order | Lukas | Dari (approved) |
| #31 | #17 | Activity diagram Order custom product | Lukas | Dari (approved) |
| #32 | #17 | Activity diagram Re-order stock | Lukas | Dari (approved) |
| #34 | #17 | Activity diagram Customer report | Lukas | Dari (approved) |
| #33 | #15 | ERD (whole system) | Dari | Lukas (approved) |
| #41 | #8 | DFD level 0 | Tyrone | Lukas (approved) |
| #42 | No issue | Relocate journey map | Lukas | No review |
| #43 | No issue | Relocate DFD | Lukas | No review |
| #48 | #45 | Issue template: new product types | Lukas | Dari (approved) |
| #35–#38, #40, #64 | #22 | LDOs (6 microservices) | Dari | Lukas (approved; #39 replaced by #64) |
| #50 | #19 | UXD testing plan | Ula | Lukas (approved) |
| #59 | No issue | Update Hong Kong service requirements | Ula | Lukas (approved) |
| #56 | #24, #66 | Component diagram | Dari | Lukas (changes requested, then approved) |
| #57, #58, #70 | #55 | Sprint report 1 (earlier versions) | Tyrone | Lukas (changes requested on #58); closed without merging, replaced by #71 |
| #71 | #55 | Sprint report 1 | Tyrone | Lukas (approved) |
| #63 | #54 | User stories | Lukas | Dari (approved) |
| #67 | #18 | Wireframes | Andries | Ula (comments), Dari (comments, then approved) |
| #68 | #61 | Requirements priority rating | Dari | Ula (comments), Lukas (approved) |
| #69 | #47 | Backend set-up workflow (install, lint, build) | Dari | Lukas (approved) |
| #72 | #51 | Two unit tests and test workflow | Lukas | Dari (approved) |
| #73 | #65 | Use case diagram update after feedback | Lukas | Dari (approved) |
| #88 | #20 | Wireflows (situations 1–6), into `dev` | Andries, Ula | Lukas, Dari, Tyrone (approved) |
| #89 | #21 | High-fidelity prototype, into `dev` | Ula, Andries | Dari (changes requested, then approved), Tyrone (approved); open, not merged |
| #90 | #19 | UXD testing plan update | Ula | Dari (approved) |
