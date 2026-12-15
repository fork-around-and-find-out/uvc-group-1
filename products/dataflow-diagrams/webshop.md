# Level 0 DFD: Webshop

The webshop is where customers order pre-made and custom products and follow their orders. It passes each order to the warehouse, PRINTZ and the Control Tower.

```mermaid
%%{init: {"flowchart": {"curve": "step", "nodeSpacing": 50, "rankSpacing": 90}}}%%
flowchart LR
    webshop(("Webshop"))
    customer["Customer"]
    warehouse["GIFTS-4-U Warehouse"]
    printz["PRINTZ"]
    ct["GIFTS-4-U Control Tower"]

    customer -->|"Account details<br/>Orders (pre-made and custom)<br/>Arrival confirmations<br/>Order problems and returns"| webshop
    webshop -->|"Stock and delivery time<br/>Order status<br/>Delay emails"| customer
    webshop -->|"Stock level requests<br/>Orders for dispatch"| warehouse
    warehouse -->|"Stock levels"| webshop
    webshop -->|"Production requests<br/>Customisation details"| printz
    printz -->|"Production order status"| webshop
    webshop -->|"Customer orders<br/>Sales trends per product"| ct
    ct -->|"Order status<br/>Delivery time"| webshop

    class webshop process
    class customer,warehouse,printz,ct entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```
