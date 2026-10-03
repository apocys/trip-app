# Precise address choices

Named IGN places show the name, reported category, postcode and municipality. A railway station, metro stop and parking with the same name can be distinguished before selection. Common source attribution appears once beneath the choices. Names use 14px text, context 12px and selection/source targets at least 44px.

The canonical label keeps its qualifiers through map labels, manual stop/stay searches, saved trips and navigation. Routing and stop DTOs still contain only `label` and the exact selected `coordinates`; display metadata stays outside strict point schemas. Existing complete BAN address labels and IDs remain unchanged. Choice order is never identity. No town or entrance is inferred from the query.

The [official IGN guide](https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/geocodage/) distinguishes BAN addresses from BD TOPO named places. Inspected public station responses use arrays for named-place category/city/postcode and strings for address fields. Only bounded reported text is retained. Control/bidi characters and recognizable coordinate text are removed from labels; clipping preserves Unicode characters. The underlying point stays unchanged. Missing locality stays missing; identical descriptions still require map/entrance review.

## Verification

Six new regression tests cover same-name places, malformed/missing metadata, full addresses, coordinate-text propagation to stop/stay labels, legacy fallback and Unicode clipping. Failing baselines precede fixes; the final focused set passes 84 tests.

The [served browser report](assets/address-locality-browser-report.json) covers eight groups: EN320/FR390/foldable690/desktop1440 choices, exact points, manual stop insertion, three pins, ordered Google export, save/reopen, inert HTML, edited pending lookup, coordinate rejection and stable sources. Upstream IGN shapes and roads are synthetic; external tiles are blocked. These are browser checks, not physical IME or receiving-app proof. Retained mobile editing passes three groups, including 802×118 coarse-pointer fields; installed-worker acceptance passes ten groups. The v117 shell keeps 156 assets and deferred activation.

A separate live public-address check distinguishes Paris Gare de Lyon railway/metro and Lyon Part-Dieu choices, displays a reference road and opens the four-provider navigation chooser. It does not launch a receiving app or use physical GPS. Public routing remains development reference data. Current source/build/served evidence is in the [release manifest](assets/address-locality-release-verification.json).

This stage enables no supplier account, booking, Google rating, traffic, signing, hosting or complete payable prices. Physical repetition awaits USB/ADB detection; production readiness remains false.
