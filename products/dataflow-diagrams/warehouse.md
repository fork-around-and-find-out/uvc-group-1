# Level 0 DFD: GIFTS-4-U Warehouse

The warehouse system keeps the stock of pre-made products, sends customer orders on to DHL and asks for new stock when it runs low.

```mermaid
flowchart LR
    wh(("GIFTS-4-U<br/>Warehouse"))
    staff["GIFTS-4-U Staff"]
    ceo["GIFTS-4-U CEO"]
    webshop["Webshop"]
    ct["GIFTS-4-U Control Tower"]
    hk["Hong Kong Novelty Goods"]
    dhl["DHL"]

    webshop -->|"Stock level requests<br/>Orders for dispatch"| wh
    wh -->|"Stock levels"| webshop
    staff -->|"Scanned SKU barcodes<br/>Manual reorders<br/>Restocked returns"| wh
    wh -->|"Stock levels<br/>Stock movements"| staff
    ceo -->|"Reorder thresholds"| wh
    wh -->|"Order statistics (trends, dead stock)"| ceo
    wh -->|"Reorder requests (SKU, quantity)<br/>Order status changes"| ct
    ct -->|"Order details"| wh
    hk -->|"Purchase order responses (can / cannot fulfil)"| wh
    wh -->|"Shipment details (route, SKUs, dimensions, fragile)"| dhl

    class wh process
    class staff,ceo,webshop,ct,hk,dhl entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```

Reorder requests reach Hong Kong through the Control Tower, which turns them into purchase orders.
