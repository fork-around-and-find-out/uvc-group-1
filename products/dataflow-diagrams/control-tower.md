# Level 0 DFD: GIFTS-4-U Control Tower

The Control Tower collects the status of every order and purchase order from the other organisations and turns it into tasks and alerts for the GIFTS-4-U staff.

```mermaid
%%{init: {"flowchart": {"curve": "step", "nodeSpacing": 50, "rankSpacing": 90}}}%%
flowchart LR
    ct(("GIFTS-4-U<br/>Control Tower"))
    staff["GIFTS-4-U Staff"]
    director["GIFTS-4-U Director"]
    webshop["Webshop"]
    warehouse["Warehouse"]
    hk["Hong Kong Novelty Goods"]
    printz["PRINTZ"]
    dhl["DHL"]

    webshop -->|"Customer orders<br/>Sales trends per product"| ct
    ct -->|"Order status<br/>Delivery time"| webshop
    warehouse -->|"Reorder requests (SKU, quantity)<br/>Order status changes"| ct
    ct -->|"Order details<br/>Reorder thresholds"| warehouse
    ct -->|"Purchase orders<br/>Late shipment notifications"| hk
    hk -->|"Purchase order status<br/>Expected arrival<br/>Supply exceptions"| ct
    ct -->|"Active production order requests"| printz
    printz -->|"Production status changes<br/>Production delays"| ct
    dhl -->|"Transit updates<br/>Delivery issues and estimated delay"| ct
    staff -->|"Task actions"| ct
    ct -->|"Task list<br/>Delay and customs alerts<br/>Purchase and production order overviews<br/>Supply exceptions"| staff
    director -->|"Production report requests<br/>Reorder thresholds"| ct
    ct -->|"Production reports<br/>Sales trends"| director

    class ct process
    class staff,director,webshop,warehouse,hk,printz,dhl entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```
