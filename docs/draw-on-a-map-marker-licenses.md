# Drawing marker artwork and license inventory

All artwork is served from this project. Search, selection and export use local assets. No competitor artwork or commercial icon service is included.

| Collection | Count | Distribution and changes |
| --- | ---: | --- |
| [Pictogrammers Material Design Icons](https://github.com/Templarian/MaterialDesign-SVG) from @mdi/svg 7.4.47 | 252 | SVG path data extracted from the 24-unit viewBox. Wrappers and IDs removed. The marker renderer supplies scale and color. The package [license notice](../public/marker-symbols-LICENSE.txt) and [Apache 2.0 terms](../public/marker-symbols-APACHE-2.0.txt) accompany these assets. |
| [flag-icons](https://github.com/lipis/flag-icons) 7.3.2 | 250 | Unmodified 4 by 3 SVGs for 249 ISO entries plus the United Nations flag. Names and codes come from the package metadata. [MIT notice](../public/drawing-flags/LICENSE.txt). |
| Project artwork | 12 | Original pharmacy, museum and railway station paths and nine landmark silhouettes. The base pin, number and letter treatments are also original. |

The nine landmarks are the Taj Mahal, India Gate, Eiffel Tower, Big Ben, Mount Fuji, Pyramids of Giza, Burj Khalifa, Golden Gate Bridge and Petronas Twin Towers. The other proposed landmarks were omitted pending recognizable art with suitable provenance.

The runtime registry in `src/lib/drawing/icon-picker.ts` enriches `marker-index.json` with source, license, rendering type and recolor support. Stable IDs index `marker-paths.json` or `public/drawing-flags/`. A flag code is never inferred from location. The UN flag is the initial neutral choice for flag mode. The upstream npm tarballs were used only to extract the selected local assets. No runtime package was added.

