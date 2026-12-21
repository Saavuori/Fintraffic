import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import type { MapGeoJSONFeature } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { type Station } from '../lib/traffic';
import {
  type FlowMetric,
  type FlowStretches,
  stationHoverHTML,
  toArrowGeoJSON,
  toRibbonGeoJSON,
} from '../lib/flow';
import { type ParkingFacility, parkingLevel } from '../lib/parking';
import { type WeathercamStation } from '../lib/weathercam';
import {
  MARKER_ICONS,
  registerMarkerIcons,
  registerSpeedLimitIcon,
  roadWeatherIconId,
  vehicleIconId,
} from '../lib/markerIcons';
import { type VariableSpeedSign, speedSignPopupHTML } from '../lib/speedLimits';
import { type ChargingStation, chargingLevel, availabilityText } from '../lib/charging';
import {
  type RoadWeatherStation,
  roadWeatherLevel,
  roadWeatherSummary,
  weatherStationName,
  ROAD_WEATHER_LEVEL_LABELS,
} from '../lib/roadWeather';
import {
  type MaintenanceSnapshot,
  type MaintenanceVehicle,
  maintenanceCategory,
  maintenanceColors,
  maintenancePopupHTML,
  minutesAgo,
} from '../lib/maintenance';
import { type LayerKey, LAYER_ORDER, type LayerVisibility, poiColors } from '../lib/layers';
import { type Theme, BASEMAP_STYLES } from '../lib/theme';
import { LocateControl } from '../../../shared/components/LocateControl';
import { CollapsedAttributionControl } from '../../../shared/lib/attribution';

/** The map's live feeds, handed up so the app can search them. */
export interface TieData {
  stations: Station[];
  facilities: ParkingFacility[];
  cameras: WeathercamStation[];
  chargers: ChargingStation[];
  weather: RoadWeatherStation[];
}

interface MapProps {
  onSelectStation: (station: Station) => void;
  onSelectFacility: (facility: ParkingFacility) => void;
  onSelectCamera: (camera: WeathercamStation) => void;
  onSelectCharger: (charger: ChargingStation) => void;
  onSelectWeather: (station: RoadWeatherStation) => void;
  visibility: LayerVisibility;
  /** What the traffic ribbons and arrows are coloured by. */
  metric: FlowMetric;
  theme: Theme;
  /** Fired per feed as it lands, with just that feed's slice. */
  onDataUpdate?: (patch: Partial<TieData>) => void;
}

const STATIONS_SOURCE = 'tms-stations';
const STATIONS_LAYER = 'tms-stations-arrows';
const STATION_LABELS_LAYER = 'tms-stations-labels';
const FLOW_SOURCE = 'traffic-flow';
const FLOW_LAYER = 'traffic-flow-ribbons';
const ROADWORKS_SOURCE = 'roadworks';
const INCIDENTS_SOURCE = 'incidents';
const PARKING_SOURCE = 'parking-facilities';
const PARKING_LAYER = 'parking-facilities-circles';
const WEATHERCAM_SOURCE = 'weathercams';
const WEATHERCAM_LAYER = 'weathercams-circles';
const CHARGING_SOURCE = 'charging-stations';
const CHARGING_LAYER = 'charging-stations-circles';
const SPEEDLIMIT_SOURCE = 'speed-limits';
const SPEEDLIMIT_LAYER = 'speed-limits-signs';
const WEATHER_SOURCE = 'road-weather';
const WEATHER_LAYER = 'road-weather-icons';
const VEHICLES_SOURCE = 'maintenance-vehicles';
const VEHICLES_LAYER = 'maintenance-vehicles-icons';
const TRAILS_SOURCE = 'maintenance-trails';
const TRAILS_LAYER = 'maintenance-trails-line';

const LAYER_IDS: Record<LayerKey, string[]> = {
  stations: [FLOW_LAYER, STATIONS_LAYER, STATION_LABELS_LAYER],
  roadworks: ['roadworks-line', 'roadworks-point'],
  incidents: ['incidents-line', 'incidents-point'],
  speedlimits: [SPEEDLIMIT_LAYER],
  weather: [WEATHER_LAYER],
  maintenance: [TRAILS_LAYER, VEHICLES_LAYER],
  parking: [PARKING_LAYER],
  weathercams: [WEATHERCAM_LAYER],
  charging: [CHARGING_LAYER],
};

function toParkingGeoJSON(facilities: ParkingFacility[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: facilities.map(facility => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [facility.longitude, facility.latitude] },
      properties: { id: facility.id, level: parkingLevel(facility) },
    })),
  };
}

function toWeathercamsGeoJSON(stations: WeathercamStation[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: stations.map(station => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [station.longitude, station.latitude] },
      properties: { id: station.id },
    })),
  };
}

function toChargingGeoJSON(stations: ChargingStation[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: stations.map(station => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [station.longitude, station.latitude] },
      properties: { id: station.id, level: chargingLevel(station) },
    })),
  };
}

function toRoadWeatherGeoJSON(stations: RoadWeatherStation[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: stations.map(station => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [station.longitude, station.latitude] },
      properties: { id: station.id, icon: roadWeatherIconId(roadWeatherLevel(station)) },
    })),
  };
}

// Age in minutes is baked in at fetch time (refreshed every poll) so the paint
// can fade a vehicle that has stopped reporting, and the older end of a trail.
function toVehiclesGeoJSON(vehicles: MaintenanceVehicle[], now: number): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: vehicles.map(vehicle => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [vehicle.longitude, vehicle.latitude] },
      properties: {
        id: vehicle.id,
        icon: vehicleIconId(maintenanceCategory(vehicle.tasks), vehicle.direction != null),
        direction: vehicle.direction ?? 0,
        age: minutesAgo(vehicle.time, now),
      },
    })),
  };
}

function toTrailsGeoJSON(
  routes: MaintenanceSnapshot['routes'],
  now: number
): GeoJSON.FeatureCollection<GeoJSON.LineString> {
  return {
    type: 'FeatureCollection',
    features: routes.features.map(route => ({
      type: 'Feature',
      geometry: route.geometry,
      properties: {
        category: maintenanceCategory(route.properties.tasks),
        age: minutesAgo(route.properties.endTime, now),
      },
    })),
  };
}

function setLayersVisible(m: maplibregl.Map, layerIds: string[], visible: boolean) {
  for (const id of layerIds) {
    if (m.getLayer(id)) {
      m.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
    }
  }
}

// Hover popups are mouse-only: on a touch screen `mousemove` fires on tap and
// leaves the popup stranded over the map with no pointer to move away.
const HOVER_CAPABLE = !window.matchMedia('(pointer: coarse)').matches;

const Map: React.FC<MapProps> = ({
  onSelectStation,
  onSelectFacility,
  onSelectCamera,
  onSelectCharger,
  onSelectWeather,
  visibility,
  metric,
  theme,
  onDataUpdate,
}) => {
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);

  // The map handlers and polls are registered once inside the mount effect, so
  // they read every callback through this ref rather than closing over the
  // mounting render's copy.
  const callbacks = {
    onSelectStation,
    onSelectFacility,
    onSelectCamera,
    onSelectCharger,
    onSelectWeather,
    onDataUpdate,
  };
  const callbacksRef = useRef(callbacks);
  useEffect(() => {
    callbacksRef.current = callbacks;
  });
  const stationsById = useRef<globalThis.Map<number, Station>>(new globalThis.Map());
  const facilitiesById = useRef<globalThis.Map<number, ParkingFacility>>(new globalThis.Map());
  const camerasById = useRef<globalThis.Map<string, WeathercamStation>>(new globalThis.Map());
  const chargersById = useRef<globalThis.Map<string, ChargingStation>>(new globalThis.Map());
  const weatherById = useRef<globalThis.Map<number, RoadWeatherStation>>(new globalThis.Map());
  const vehiclesById = useRef<globalThis.Map<number, MaintenanceVehicle>>(new globalThis.Map());
  const hoverPopupRef = useRef<maplibregl.Popup | null>(null);
  const clickPopupRef = useRef<maplibregl.Popup | null>(null);

  // Latest visibility, readable from the mount effect's fetch closures so a
  // layer added after the user toggled it off still starts hidden.
  const visibilityRef = useRef(visibility);
  // Same trick for the theme: the fetch closures bake paint colors in at
  // add-time, so they read the current theme rather than the mounted one.
  const themeRef = useRef(theme);
  // And for the metric, which the station poll colours by.
  const metricRef = useRef(metric);
  const flowRef = useRef<FlowStretches | null>(null);
  // Set by the mount effect; redraws the traffic from what is already fetched.
  const drawTrafficRef = useRef<(() => void) | null>(null);
  // Theme whose basemap style is currently loaded, so the effect below can tell
  // a real switch from its own first run (the map mounts with the right style).
  const styleThemeRef = useRef(theme);
  // Set by the mount effect; lets the theme effect rebuild the layers a
  // setStyle() has just discarded.
  const installLayersRef = useRef<(() => void) | null>(null);
  // False while a style swap is in flight: a poll that lands mid-swap must not
  // add its source to a style that is about to be thrown away.
  const styleReadyRef = useRef(false);

  // Swap the basemap when the theme changes. setStyle() throws away every
  // custom source, layer and marker image, so the install has to run again once
  // the new style is ready — layer visibility survives via visibilityRef.
  useEffect(() => {
    themeRef.current = theme;
    const m = map.current;
    if (!m || styleThemeRef.current === theme) return;
    styleThemeRef.current = theme;
    styleReadyRef.current = false;
    m.setStyle(BASEMAP_STYLES[theme]);

    // Whichever of these lands first means the new style is ready to take
    // sources again. isStyleLoaded() is deliberately not consulted: it still
    // reports false at this point (tiles are outstanding) even though
    // addSource/addLayer are already accepted.
    let installed = false;
    const onReady = () => {
      if (installed) return;
      installed = true;
      m.off('style.load', onReady);
      m.off('styledata', onReady);
      styleReadyRef.current = true;
      installLayersRef.current?.();
    };
    m.on('style.load', onReady);
    m.on('styledata', onReady);
    return () => {
      m.off('style.load', onReady);
      m.off('styledata', onReady);
    };
  }, [theme]);

  // Apply visibility (from App) to the map whenever it changes. Layers not yet
  // added are skipped and picked up when their fetch adds them.
  useEffect(() => {
    visibilityRef.current = visibility;
    const m = map.current;
    if (!m) return;
    for (const key of LAYER_ORDER) {
      setLayersVisible(m, LAYER_IDS[key], visibility[key]);
    }
  }, [visibility]);

  useEffect(() => {
    metricRef.current = metric;
    drawTrafficRef.current?.();
  }, [metric]);

  useEffect(() => {
    if (map.current || !mapContainer.current) return;

    const m = new maplibregl.Map({
      container: mapContainer.current,
      style: BASEMAP_STYLES[themeRef.current],
      center: [24.9384, 60.1699], // Helsinki center
      zoom: 6,
      pitch: 45,
      // Own compact attribution bottom-left (see meri) instead of the default
      // expanded one bottom-right.
      attributionControl: false,
    });
    map.current = m;
    m.addControl(
      new CollapsedAttributionControl({ customAttribution: 'Road network: Väylävirasto (CC BY 4.0)' }),
      'bottom-left'
    );

    hoverPopupRef.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12 });
    clickPopupRef.current = new maplibregl.Popup({ closeButton: true, offset: 12, maxWidth: '280px' });

    const showPoiPopup = (
      lngLat: [number, number],
      title: string,
      description: string,
      speedLimit?: number,
      versionTime?: string
    ) => {
      const limitLine = speedLimit ? `<br/><span class="popup-desc">Work-zone speed limit: ${speedLimit} km/h</span>` : '';
      const updatedLine = versionTime
        ? `<br/><span class="popup-desc">Updated ${new Date(versionTime).toLocaleString('fi-FI')}</span>`
        : '';
      clickPopupRef.current
        ?.setLngLat(lngLat)
        .setHTML(
          `<strong>${title || 'Traffic message'}</strong>${description ? `<br/><span class="popup-desc">${description}</span>` : ''}${limitLine}${updatedLine}`
        )
        .addTo(m);
    };

    // Layers are re-added after every theme swap, but map event listeners
    // survive setStyle() — without this guard each swap would stack another
    // copy of every handler (double popups, double flyTo).
    const boundLayers = new Set<string>();
    const bindOnce = (layerId: string, bind: () => void) => {
      if (boundLayers.has(layerId)) return;
      boundLayers.add(layerId);
      bind();
    };

    const attachPoiInteractions = (layerId: string) => bindOnce(layerId, () => {
      m.on('mouseenter', layerId, () => {
        m.getCanvas().style.cursor = 'pointer';
      });
      m.on('mouseleave', layerId, () => {
        m.getCanvas().style.cursor = '';
      });
      m.on('click', layerId, e => {
        const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
        if (!feature) return;
        const props = feature.properties as {
          title?: string;
          description?: string;
          speedLimit?: number;
          versionTime?: string;
        };
        const lngLat: [number, number] =
          feature.geometry.type === 'Point'
            ? (feature.geometry.coordinates as [number, number])
            : [e.lngLat.lng, e.lngLat.lat];
        showPoiPopup(lngLat, props.title ?? '', props.description ?? '', props.speedLimit, props.versionTime);
      });
    });

    const fetchPoiLayer = async (
      url: string,
      sourceId: string,
      lineColor: string,
      iconImage: string
    ) => {
      try {
        const res = await fetch(url);
        const geojson = await res.json();

        const source = m.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
        if (source) {
          source.setData(geojson);
          return;
        }

        // A theme switch may be mid-flight; the reinstall that follows it will
        // re-add this layer against the new style.
        if (!styleReadyRef.current) return;

        m.addSource(sourceId, { type: 'geojson', data: geojson });
        m.addLayer({
          id: `${sourceId}-line`,
          type: 'line',
          source: sourceId,
          // Dashed, so an amber road work is not read as amber traffic.
          paint: {
            'line-color': lineColor,
            'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2, 11, 4],
            'line-opacity': 0.85,
            'line-dasharray': [1.2, 0.8],
          },
        });
        m.addLayer({
          id: `${sourceId}-point`,
          type: 'symbol',
          source: sourceId,
          // Only draw the marker on point features; line features already show
          // as the colored line above (a circle/symbol layer would otherwise
          // repeat the icon at every vertex of a line).
          filter: ['==', ['geometry-type'], 'Point'],
          layout: {
            'icon-image': iconImage,
            'icon-size': 0.8,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        attachPoiInteractions(`${sourceId}-line`);
        attachPoiInteractions(`${sourceId}-point`);
        // sourceId is the LayerKey for the POI layers ('roadworks' / 'incidents').
        setLayersVisible(m, [`${sourceId}-line`, `${sourceId}-point`], visibilityRef.current[sourceId as LayerKey]);
      } catch (err) {
        console.error(`Failed to fetch ${sourceId}`, err);
      }
    };

    const bindStationInteractions = (layerId: string) => bindOnce(layerId, () => {
      // A ribbon runs under everything else, so it only answers where nothing
      // more specific does.
      const stationAt = (e: maplibregl.MapLayerMouseEvent): Station | undefined => {
        const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
        if (!feature) return undefined;
        if (layerId === FLOW_LAYER) {
          const above = LAYER_ORDER.flatMap(key => LAYER_IDS[key]).filter(id => id !== FLOW_LAYER && m.getLayer(id));
          if (m.queryRenderedFeatures(e.point, { layers: above }).length > 0) return undefined;
        }
        return stationsById.current.get((feature.properties as { id: number }).id);
      };

      m.on('mouseenter', layerId, () => {
        m.getCanvas().style.cursor = 'pointer';
      });

      m.on('mouseleave', layerId, () => {
        m.getCanvas().style.cursor = '';
        hoverPopupRef.current?.remove();
      });

      if (HOVER_CAPABLE) m.on('mousemove', layerId, e => {
        const station = stationAt(e);
        if (!station) return;
        hoverPopupRef.current
          ?.setLngLat(layerId === FLOW_LAYER ? e.lngLat : [station.longitude, station.latitude])
          .setHTML(stationHoverHTML(station, Date.now()))
          .addTo(m);
      });

      m.on('click', layerId, e => {
        const station = stationAt(e);
        if (!station) return;
        callbacksRef.current.onSelectStation(station);
        m.flyTo({
          center: [station.longitude, station.latitude],
          zoom: Math.max(m.getZoom(), 12),
          essential: true,
        });
      });
    });

    // Joins the latest readings to the road geometry and draws both. Cheap
    // enough to rerun whole on every poll, metric change and turn of the map.
    const drawTraffic = () => {
      if (!styleReadyRef.current || stationsById.current.size === 0) return;
      const now = Date.now();
      const ribbons = toRibbonGeoJSON(
        flowRef.current ?? { type: 'FeatureCollection', complete: false, features: [] },
        stationsById.current,
        metricRef.current,
        themeRef.current,
        now
      );
      const arrows = toArrowGeoJSON(
        stationsById.current.values(),
        metricRef.current,
        themeRef.current,
        now,
        m.getBearing()
      );

      const flowSource = m.getSource(FLOW_SOURCE) as maplibregl.GeoJSONSource | undefined;
      const stationsSource = m.getSource(STATIONS_SOURCE) as maplibregl.GeoJSONSource | undefined;
      if (flowSource && stationsSource) {
        flowSource.setData(ribbons);
        stationsSource.setData(arrows);
        return;
      }

      m.addSource(FLOW_SOURCE, { type: 'geojson', data: ribbons });
      m.addSource(STATIONS_SOURCE, { type: 'geojson', data: arrows });

      // Ribbon width at a zoom, and the shift that puts the ribbon wholly on
      // its own side of the centre line (geometry runs in the direction of
      // travel, so positive is the driver's right).
      const width = (scale: number): maplibregl.ExpressionSpecification => ['*', ['get', 'weight'], scale];
      const shift = (scale: number): maplibregl.ExpressionSpecification => [
        '+', ['*', ['get', 'weight'], scale / 2], 0.6,
      ];
      m.addLayer(
        {
          id: FLOW_LAYER,
          type: 'line',
          source: FLOW_SOURCE,
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': ['get', 'color'],
            'line-width': ['interpolate', ['linear'], ['zoom'], 5, width(1.2), 9, width(1.4), 14, width(3)],
            'line-offset': ['interpolate', ['linear'], ['zoom'], 5, shift(1.2), 9, shift(1.4), 14, shift(3)],
            // Fades with distance from the station: the reading is a point
            // measurement, and says less the farther out it is drawn.
            'line-opacity': ['match', ['get', 'band'], 0, 0.9, 1, 0.5, 0.22],
          },
        },
        // Under the basemap's own place and road names.
        m.getStyle().layers.find(layer => layer.type === 'symbol')?.id
      );
      m.addLayer({
        id: STATIONS_LAYER,
        type: 'symbol',
        source: STATIONS_SOURCE,
        // Farther out the arrows would cover the ribbons they belong to.
        minzoom: 7.5,
        layout: {
          'icon-image': ['concat', 'flow-arrow-', ['get', 'color']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], 7.5, 0.4, 11, 0.85, 14, 1.2],
          'icon-rotate': ['get', 'heading'],
          'icon-rotation-alignment': 'map',
          // Turns with the arrow, so +x is the driver's right both ways.
          'icon-offset': [9, 0],
          'icon-allow-overlap': true,
          'icon-ignore-placement': true,
        },
        paint: { 'icon-opacity': ['case', ['get', 'stale'], 0.45, 1] },
      });
      m.addLayer({
        id: STATION_LABELS_LAYER,
        type: 'symbol',
        source: STATIONS_SOURCE,
        minzoom: 8,
        layout: {
          'text-field': [
            'step', ['zoom'],
            ['get', 'short'],
            10, ['get', 'medium'],
            12, ['get', 'full'],
          ],
          'text-font': ['Montserrat Medium'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 8, 10, 13, 12.5],
          'text-anchor': ['get', 'anchor'],
          'text-offset': ['array', 'number', 2, ['get', 'offset']],
          'text-justify': 'auto',
          'text-max-width': 30,
          'symbol-sort-key': ['get', 'priority'],
        },
        paint: {
          'text-color': ['get', 'color'],
          'text-halo-color': themeRef.current === 'dark' ? '#0b0f14' : '#ffffff',
          'text-halo-width': 1.6,
        },
      });
      setLayersVisible(m, LAYER_IDS.stations, visibilityRef.current.stations);
      bindStationInteractions(FLOW_LAYER);
      bindStationInteractions(STATIONS_LAYER);
    };
    drawTrafficRef.current = drawTraffic;

    const fetchFlow = async () => {
      try {
        const res = await fetch('/api/tie/flow');
        if (!res.ok) return; // still being built; the interval asks again
        flowRef.current = await res.json();
        drawTraffic();
      } catch (err) {
        console.error('Failed to fetch traffic-flow geometry', err);
      }
    };

    const fetchStations = async () => {
      try {
        const res = await fetch('/api/tie/tms');
        if (!res.ok) return; // cold start; the next poll picks it up
        const stations: Station[] = await res.json();

        stationsById.current = new globalThis.Map(stations.map(s => [s.id, s]));
        callbacksRef.current.onDataUpdate?.({ stations });
        drawTraffic();
      } catch (err) {
        console.error('Failed to fetch TMS data', err);
      }
    };

    const fetchSpeedLimits = async () => {
      try {
        const res = await fetch('/api/tie/speedlimits');
        const signs: VariableSpeedSign[] = await res.json();

        const source = m.getSource(SPEEDLIMIT_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (!source && !styleReadyRef.current) return;

        // The sign images carry the displayed number baked in, so each distinct
        // limit needs its own image — registered lazily as values appear (a new
        // value can show up on any poll, and a style swap drops all images).
        for (const sign of new Set(signs.map(s => s.speedLimit))) {
          registerSpeedLimitIcon(m, sign);
        }

        const geojson: GeoJSON.FeatureCollection<GeoJSON.Point> = {
          type: 'FeatureCollection',
          features: signs.map(sign => ({
            type: 'Feature',
            geometry: { type: 'Point', coordinates: [sign.longitude, sign.latitude] },
            properties: { id: sign.id, speedLimit: sign.speedLimit, effectDate: sign.effectDate ?? '' },
          })),
        };

        if (source) {
          source.setData(geojson);
          return;
        }

        m.addSource(SPEEDLIMIT_SOURCE, { type: 'geojson', data: geojson });
        m.addLayer({
          id: SPEEDLIMIT_LAYER,
          type: 'symbol',
          source: SPEEDLIMIT_SOURCE,
          layout: {
            'icon-image': ['concat', 'speedlimit-', ['to-string', ['get', 'speedLimit']], '-icon'],
            'icon-size': 0.8,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        setLayersVisible(m, LAYER_IDS.speedlimits, visibilityRef.current.speedlimits);

        bindOnce(SPEEDLIMIT_LAYER, () => {
          m.on('mouseenter', SPEEDLIMIT_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', SPEEDLIMIT_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', SPEEDLIMIT_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { speedLimit: number; effectDate?: string };

            hoverPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(speedSignPopupHTML(props))
              .addTo(m);
          });

          // Touch screens get no hover, so a tap opens the same details in the
          // closeable click popup instead.
          m.on('click', SPEEDLIMIT_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { speedLimit: number; effectDate?: string };

            clickPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(speedSignPopupHTML(props))
              .addTo(m);
          });
        });
      } catch (err) {
        console.error('Failed to fetch variable speed limits', err);
      }
    };

    const fetchParking = async () => {
      try {
        const res = await fetch('/api/tie/parking');
        const allFacilities: ParkingFacility[] = await res.json();
        // Facilities with no live utilization row yet carry no useful info — hide them.
        const facilities = allFacilities.filter(f => f.spacesAvailable != null);

        facilitiesById.current = new globalThis.Map(facilities.map(f => [f.id, f]));
        callbacksRef.current.onDataUpdate?.({ facilities });

        const geojson = toParkingGeoJSON(facilities);
        const source = m.getSource(PARKING_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (source) {
          source.setData(geojson);
          return;
        }

        if (!styleReadyRef.current) return;

        m.addSource(PARKING_SOURCE, { type: 'geojson', data: geojson });
        m.addLayer({
          id: PARKING_LAYER,
          type: 'symbol',
          source: PARKING_SOURCE,
          layout: {
            'icon-image': [
              'match', ['get', 'level'],
              'plenty', MARKER_ICONS.parking.plenty,
              'limited', MARKER_ICONS.parking.limited,
              'full', MARKER_ICONS.parking.full,
              MARKER_ICONS.parking.unknown,
            ],
            'icon-size': 0.8,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        setLayersVisible(m, LAYER_IDS.parking, visibilityRef.current.parking);

        bindOnce(PARKING_LAYER, () => {
          m.on('mouseenter', PARKING_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', PARKING_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', PARKING_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { id: number };
            const facility = facilitiesById.current.get(props.id);
            if (!facility) return;
            const spacesText =
              facility.spacesAvailable != null ? `${facility.spacesAvailable} / ${facility.capacity} free` : 'no data';

            hoverPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(`<strong>${facility.name}</strong><br/>${spacesText}`)
              .addTo(m);
          });

          m.on('click', PARKING_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature) return;
            const props = feature.properties as { id: number };
            const facility = facilitiesById.current.get(props.id);
            if (!facility) return;

            callbacksRef.current.onSelectFacility(facility);
            m.flyTo({
              center: [facility.longitude, facility.latitude],
              zoom: 14,
              essential: true,
            });
          });
        });
      } catch (err) {
        console.error('Failed to fetch parking data', err);
      }
    };

    const fetchWeathercams = async () => {
      try {
        const res = await fetch('/api/tie/weathercams');
        const stations: WeathercamStation[] = await res.json();

        camerasById.current = new globalThis.Map(stations.map(s => [s.id, s]));
        callbacksRef.current.onDataUpdate?.({ cameras: stations });

        const geojson = toWeathercamsGeoJSON(stations);
        const source = m.getSource(WEATHERCAM_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (source) {
          source.setData(geojson);
          return;
        }

        if (!styleReadyRef.current) return;

        m.addSource(WEATHERCAM_SOURCE, { type: 'geojson', data: geojson });
        m.addLayer({
          id: WEATHERCAM_LAYER,
          type: 'symbol',
          source: WEATHERCAM_SOURCE,
          layout: {
            'icon-image': MARKER_ICONS.weathercam,
            'icon-size': 0.8,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        setLayersVisible(m, LAYER_IDS.weathercams, visibilityRef.current.weathercams);

        bindOnce(WEATHERCAM_LAYER, () => {
          m.on('mouseenter', WEATHERCAM_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', WEATHERCAM_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', WEATHERCAM_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { id: string };
            const camera = camerasById.current.get(props.id);
            if (!camera) return;

            hoverPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(`<strong>${camera.name}</strong><br/>${camera.presets.length} camera view(s)`)
              .addTo(m);
          });

          m.on('click', WEATHERCAM_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature) return;
            const props = feature.properties as { id: string };
            const camera = camerasById.current.get(props.id);
            if (!camera) return;

            callbacksRef.current.onSelectCamera(camera);
            m.flyTo({
              center: [camera.longitude, camera.latitude],
              zoom: 14,
              essential: true,
            });
          });
        });
      } catch (err) {
        console.error('Failed to fetch weathercam data', err);
      }
    };

    const fetchCharging = async () => {
      try {
        const res = await fetch('/api/tie/charging');
        const stations: ChargingStation[] = await res.json();

        chargersById.current = new globalThis.Map(stations.map(s => [s.id, s]));
        callbacksRef.current.onDataUpdate?.({ chargers: stations });

        const geojson = toChargingGeoJSON(stations);
        const source = m.getSource(CHARGING_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (source) {
          source.setData(geojson);
          return;
        }

        if (!styleReadyRef.current) return;

        m.addSource(CHARGING_SOURCE, { type: 'geojson', data: geojson });
        m.addLayer({
          id: CHARGING_LAYER,
          type: 'symbol',
          source: CHARGING_SOURCE,
          layout: {
            'icon-image': [
              'match', ['get', 'level'],
              'available', MARKER_ICONS.charging.available,
              'limited', MARKER_ICONS.charging.limited,
              'full', MARKER_ICONS.charging.full,
              MARKER_ICONS.charging.unknown,
            ],
            'icon-size': 0.8,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        setLayersVisible(m, LAYER_IDS.charging, visibilityRef.current.charging);

        bindOnce(CHARGING_LAYER, () => {
          m.on('mouseenter', CHARGING_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', CHARGING_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', CHARGING_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { id: string };
            const charger = chargersById.current.get(props.id);
            if (!charger) return;

            hoverPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(`<strong>${charger.name}</strong><br/>${availabilityText(charger)}`)
              .addTo(m);
          });

          m.on('click', CHARGING_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature) return;
            const props = feature.properties as { id: string };
            const charger = chargersById.current.get(props.id);
            if (!charger) return;

            callbacksRef.current.onSelectCharger(charger);
            m.flyTo({
              center: [charger.longitude, charger.latitude],
              zoom: 14,
              essential: true,
            });
          });
        });
      } catch (err) {
        console.error('Failed to fetch charging data', err);
      }
    };

    const fetchRoadWeather = async () => {
      try {
        const res = await fetch('/api/tie/weather');
        const stations: RoadWeatherStation[] = await res.json();

        weatherById.current = new globalThis.Map(stations.map(s => [s.id, s]));
        callbacksRef.current.onDataUpdate?.({ weather: stations });

        const geojson = toRoadWeatherGeoJSON(stations);
        const source = m.getSource(WEATHER_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (source) {
          source.setData(geojson);
          return;
        }

        if (!styleReadyRef.current) return;

        m.addSource(WEATHER_SOURCE, { type: 'geojson', data: geojson });
        m.addLayer({
          id: WEATHER_LAYER,
          type: 'symbol',
          source: WEATHER_SOURCE,
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': 0.7,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
        setLayersVisible(m, LAYER_IDS.weather, visibilityRef.current.weather);

        bindOnce(WEATHER_LAYER, () => {
          m.on('mouseenter', WEATHER_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', WEATHER_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', WEATHER_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return;
            const props = feature.properties as { id: number };
            const station = weatherById.current.get(props.id);
            if (!station) return;

            hoverPopupRef.current
              ?.setLngLat(feature.geometry.coordinates as [number, number])
              .setHTML(
                `<strong>${weatherStationName(station.name)}</strong><br/>` +
                  `${roadWeatherSummary(station)}<br/>` +
                  `<span class="popup-desc">${ROAD_WEATHER_LEVEL_LABELS[roadWeatherLevel(station)]}</span>`
              )
              .addTo(m);
          });

          m.on('click', WEATHER_LAYER, e => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature) return;
            const props = feature.properties as { id: number };
            const station = weatherById.current.get(props.id);
            if (!station) return;

            callbacksRef.current.onSelectWeather(station);
            m.flyTo({
              center: [station.longitude, station.latitude],
              zoom: 12,
              essential: true,
            });
          });
        });
      } catch (err) {
        console.error('Failed to fetch road weather data', err);
      }
    };

    const fetchMaintenance = async () => {
      try {
        const res = await fetch('/api/tie/maintenance');
        const snapshot: MaintenanceSnapshot = await res.json();
        const now = Date.now();

        vehiclesById.current = new globalThis.Map(snapshot.vehicles.map(v => [v.id, v]));

        const vehicles = toVehiclesGeoJSON(snapshot.vehicles, now);
        const trails = toTrailsGeoJSON(snapshot.routes, now);
        const vehiclesSource = m.getSource(VEHICLES_SOURCE) as maplibregl.GeoJSONSource | undefined;
        const trailsSource = m.getSource(TRAILS_SOURCE) as maplibregl.GeoJSONSource | undefined;
        if (vehiclesSource && trailsSource) {
          vehiclesSource.setData(vehicles);
          trailsSource.setData(trails);
          return;
        }

        if (!styleReadyRef.current) return;

        const colors = maintenanceColors(themeRef.current);
        m.addSource(TRAILS_SOURCE, { type: 'geojson', data: trails });
        m.addSource(VEHICLES_SOURCE, { type: 'geojson', data: vehicles });
        // Trails go under the station markers so a ploughed motorway doesn't
        // bury the traffic arrows along it.
        m.addLayer(
          {
            id: TRAILS_LAYER,
            type: 'line',
            source: TRAILS_SOURCE,
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
              'line-color': [
                'match', ['get', 'category'],
                'plough', colors.plough,
                'grit', colors.grit,
                colors.other,
              ],
              'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 12, 4],
              // The trail fades over its hour, so the road covered most
              // recently reads strongest.
              'line-opacity': ['interpolate', ['linear'], ['get', 'age'], 0, 0.8, 60, 0.2],
            },
          },
          m.getLayer(STATIONS_LAYER) ? STATIONS_LAYER : undefined
        );
        m.addLayer({
          id: VEHICLES_LAYER,
          type: 'symbol',
          source: VEHICLES_SOURCE,
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': 0.7,
            // Arrow icons point up; the dot variant is symmetric, so rotating
            // it by the 0 fallback is harmless.
            'icon-rotate': ['get', 'direction'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
          paint: {
            // A vehicle that has gone quiet fades over the rest of the hour.
            'icon-opacity': ['interpolate', ['linear'], ['get', 'age'], 15, 1, 60, 0.45],
          },
        });
        setLayersVisible(m, LAYER_IDS.maintenance, visibilityRef.current.maintenance);

        bindOnce(VEHICLES_LAYER, () => {
          const vehicleAt = (e: maplibregl.MapLayerMouseEvent) => {
            const feature = e.features?.[0] as MapGeoJSONFeature | undefined;
            if (!feature || feature.geometry.type !== 'Point') return null;
            const vehicle = vehiclesById.current.get((feature.properties as { id: number }).id);
            return vehicle ? { vehicle, at: feature.geometry.coordinates as [number, number] } : null;
          };

          m.on('mouseenter', VEHICLES_LAYER, () => {
            m.getCanvas().style.cursor = 'pointer';
          });

          m.on('mouseleave', VEHICLES_LAYER, () => {
            m.getCanvas().style.cursor = '';
            hoverPopupRef.current?.remove();
          });

          if (HOVER_CAPABLE) m.on('mousemove', VEHICLES_LAYER, e => {
            const hit = vehicleAt(e);
            if (!hit) return;
            hoverPopupRef.current?.setLngLat(hit.at).setHTML(maintenancePopupHTML(hit.vehicle, Date.now())).addTo(m);
          });

          // There is no stable vehicle id to follow, so a tap opens the
          // details in the closeable popup rather than selecting.
          m.on('click', VEHICLES_LAYER, e => {
            const hit = vehicleAt(e);
            if (!hit) return;
            clickPopupRef.current?.setLngLat(hit.at).setHTML(maintenancePopupHTML(hit.vehicle, Date.now())).addTo(m);
          });
        });
      } catch (err) {
        console.error('Failed to fetch maintenance tracking', err);
      }
    };

    const intervalIds: ReturnType<typeof setInterval>[] = [];

    const fetchRoadworks = () =>
      fetchPoiLayer('/api/tie/roadworks', ROADWORKS_SOURCE, poiColors(themeRef.current).roadworks, MARKER_ICONS.roadworks);
    const fetchIncidents = () =>
      fetchPoiLayer('/api/tie/incidents', INCIDENTS_SOURCE, poiColors(themeRef.current).incidents, MARKER_ICONS.incidents);

    // Everything a style owns: marker images plus every source and layer. Runs
    // on first load and again after each theme swap, since setStyle() drops the
    // lot. The fetch helpers re-add whatever is missing and only setData when
    // it survived, so this is safe to call repeatedly.
    const installLayers = () => {
      registerMarkerIcons(m, themeRef.current);

      // Sequenced so the stations/road layers are always added (and thus
      // stacked below) before the POI layers, regardless of fetch timing.
      if (!flowRef.current) fetchFlow();
      fetchStations().then(() => {
        fetchRoadworks();
        fetchIncidents();
        fetchSpeedLimits();
        fetchRoadWeather();
        fetchMaintenance();
        fetchParking();
        fetchWeathercams();
        fetchCharging();
      });
    };
    installLayersRef.current = installLayers;

    m.on('load', () => {
      styleReadyRef.current = true;
      installLayers();

      // Registered once — a theme swap reinstalls layers, not timers.
      intervalIds.push(setInterval(fetchStations, 60000));
      // The road geometry is static once whole; a freshly started backend
      // hands it out in parts.
      intervalIds.push(
        setInterval(() => {
          if (!flowRef.current?.complete) fetchFlow();
        }, 20000)
      );
      // Labels sit beside their arrow on screen, so they move when it turns.
      m.on('rotateend', drawTraffic);
      intervalIds.push(setInterval(fetchRoadworks, 120000));
      intervalIds.push(setInterval(fetchIncidents, 120000));
      // Variable limits change with conditions; the backend refreshes every
      // minute, so match that.
      intervalIds.push(setInterval(fetchSpeedLimits, 60000));
      // Road weather refreshes on the backend every 3 min; vehicles every minute.
      intervalIds.push(setInterval(fetchRoadWeather, 180000));
      intervalIds.push(setInterval(fetchMaintenance, 60000));
      intervalIds.push(setInterval(fetchParking, 60000));
      // Weathercam stations/presets rarely change, so poll infrequently — the
      // camera images themselves are fetched fresh directly from
      // weathercam.digitraffic.fi by <img> tags, not through this list.
      intervalIds.push(setInterval(fetchWeathercams, 300000));
      // Charging locations change rarely; live availability updates on the
      // backend's 5-min poll, so refreshing here every 5 min is plenty.
      intervalIds.push(setInterval(fetchCharging, 300000));
    });

    return () => {
      intervalIds.forEach(clearInterval);
      installLayersRef.current = null;
      drawTrafficRef.current = null;
      m.remove();
      map.current = null;
    };
  }, []);

  return (
    <>
      <div ref={mapContainer} className="map-container" />
      <LocateControl getMap={() => map.current} />
    </>
  );
};

export default Map;
