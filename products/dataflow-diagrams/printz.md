# Level 0 DFD: PRINTZ

PRINTZ produces the custom products. Its system receives production requests from the webshop, reports every status change to the Control Tower and books DHL when an order is ready for pickup.

```mermaid
%%{init: {"flowchart": {"curve": "step", "nodeSpacing": 50, "rankSpacing": 90}}}%%
flowchart LR
    printz(("PRINTZ"))
    pstaff["PRINTZ Staff"]
    webshop["Webshop"]
    ct["GIFTS-4-U Control Tower"]
    dhl["DHL"]

    webshop -->|"Production requests<br/>Customisation details"| printz
    printz -->|"Production order status"| webshop
    ct -->|"Active production order requests"| printz
    printz -->|"Production status changes<br/>Production delays"| ct
    printz -->|"Pickup bookings (route, weight, dimensions)"| dhl
    dhl -->|"Delivered orders (marked as received)"| printz
    pstaff -->|"Status changes"| printz
    printz -->|"Production checklist"| pstaff

    class printz process
    class pstaff,webshop,ct,dhl entity
    classDef process fill:#FDE9D9,stroke:#C55A11,color:#000,font-weight:bold
    classDef entity fill:#E6F1FB,stroke:#185FA5,color:#0C447C
```
