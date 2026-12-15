# Level 0 dataflow diagrams

One Level 0 DFD per organisation. Each diagram puts that organisation's system in the middle as the single process, with the other organisations and the people who use it as external entities. The flows follow the [use case diagram](../use-case-diagram.png), the [Control Tower DFD](../UCV%20DFD.png) and the calls between the services in `code/backend`.

| Organisation | Mermaid source | Image |
|---|---|---|
| GIFTS-4-U Control Tower | [control-tower.md](control-tower.md) | [control-tower.png](control-tower.png) |
| GIFTS-4-U Warehouse | [warehouse.md](warehouse.md) | [warehouse.png](warehouse.png) |
| Webshop | [webshop.md](webshop.md) | [webshop.png](webshop.png) |
| Hong Kong Novelty Goods | [hong-kong.md](hong-kong.md) | [hong-kong.png](hong-kong.png) |
| PRINTZ | [printz.md](printz.md) | [printz.png](printz.png) |
| DHL | [dhl.md](dhl.md) | [dhl.png](dhl.png) |

The images are rendered from the Mermaid sources with [mermaid-cli](https://github.com/mermaid-js/mermaid-cli): `mmdc -i <file>.mmd -o <file>.png -b white -s 2`. Change the Mermaid source first, then render the image again.
