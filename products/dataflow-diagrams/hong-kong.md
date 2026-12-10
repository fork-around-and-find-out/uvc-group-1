# Level 0 DFD: Hong Kong Novelty Goods

Hong Kong Novelty Goods supplies the pre-made products. Its system receives purchase orders, reports their progress and any supply problems, and books the shipment to the Netherlands.

```mermaid
flowchart LR
    hk(("Hong Kong<br/>Novelty Goods"))
    hkstaff["Hong Kong Staff"]
    ct["GIFTS-4-U Control Tower"]
    warehouse["GIFTS-4-U Warehouse"]
    dhl["DHL"]

    ct -->|"Purchase orders (SKU, quantity, date, urgent)<br/>Late shipment notifications"| hk
    hk -->|"Purchase order status<br/>Expected arrival<br/>Supply exceptions (out of stock, unable to fulfil, incident)"| ct
    hk -->|"Purchase order responses (can / cannot fulfil)"| warehouse
    hk -->|"Inbound shipment bookings (international)"| dhl
    hkstaff -->|"Status updates<br/>Reported exceptions"| hk
    hk -->|"Open purchase orders"| hkstaff

    class hk process
    class hkstaff,ct,warehouse,dhl entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```
