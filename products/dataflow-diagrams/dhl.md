# Level 0 DFD: DHL

DHL carries every shipment: stock from Hong Kong to the warehouse, and customer orders from the warehouse and PRINTZ to the customer. Its system receives the bookings and reports the progress of each shipment.

```mermaid
%%{init: {"flowchart": {"curve": "step", "nodeSpacing": 50, "rankSpacing": 90}}}%%
flowchart LR
    dhl(("DHL"))
    driver["DHL Staff"]
    warehouse["GIFTS-4-U Warehouse"]
    hk["Hong Kong Novelty Goods"]
    printz["PRINTZ"]
    ct["GIFTS-4-U Control Tower"]

    warehouse -->|"Shipment details (route, SKUs, dimensions, fragile)"| dhl
    hk -->|"Inbound shipment bookings (international)"| dhl
    printz -->|"Pickup bookings (route, weight, dimensions)"| dhl
    dhl -->|"Transit updates<br/>Delivery issues and estimated delay"| ct
    dhl -->|"Delivered orders (marked as received)"| printz
    driver -->|"Shipment status updates"| dhl
    dhl -->|"Shipments to handle"| driver

    class dhl process
    class driver,warehouse,hk,printz,ct entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```
