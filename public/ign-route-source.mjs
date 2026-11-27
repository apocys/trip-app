export const IGN_ROUTE_SOURCE = Object.freeze({
  name: 'IGN Géoplateforme · BD TOPO',
  url: 'https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/calcul-itineraire/',
  attribution: 'IGN · BD TOPO®'
});

export function isIgnRouteSource(source) {
  return source?.name === IGN_ROUTE_SOURCE.name && source.url === IGN_ROUTE_SOURCE.url &&
    typeof source.attribution === 'string' && /^IGN · BD TOPO®(?: · \d{4}-\d{2}-\d{2})?$/u.test(source.attribution);
}
