import {
  AfterViewInit,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import mapboxgl, { LngLatLike } from 'mapbox-gl';
import { environment } from '../../../environments/environment';
import { v4 as UUIDv4 } from 'uuid';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PropertiesService } from '../../services/properties.service';

mapboxgl.accessToken = environment.mapboxKey;

interface Marker {
  id: string;
  mapboxMarker: mapboxgl.Marker;
  savedPropertyId: string | null;
}

interface MarkerForm {
  name: string;
  description: string;
  price: number;
  tags: string;
}

@Component({
  selector: 'app-markers-page',
  imports: [DecimalPipe, FormsModule],
  templateUrl: './markers-page.component.html',
})
export class MarkersPageComponent implements AfterViewInit {
  propertiesService = inject(PropertiesService);

  divElement = viewChild<ElementRef>('map');
  map = signal<mapboxgl.Map | null>(null);
  markers = signal<Marker[]>([]);

  selectedMarker = signal<Marker | null>(null);
  markerForm = signal<MarkerForm>({
    name: '',
    description: '',
    price: 0,
    tags: '',
  });
  saveModal = viewChild<ElementRef<HTMLDialogElement>>('saveModal');

  async ngAfterViewInit() {
    if (!this.divElement()?.nativeElement) return;

    await new Promise((resolve) => setTimeout(resolve, 80));

    const element = this.divElement()!.nativeElement;

    const map = new mapboxgl.Map({
      container: element, // container ID
      style: 'mapbox://styles/mapbox/streets-v12', // style URL
      center: [-122.40985, 37.793085], // starting position [lng, lat]
      zoom: 14,
    });

    // const marker = new mapboxgl.Marker({
    //   draggable: false,
    //   color: '#000',
    // })
    //   .setLngLat([-122.40985, 37.793085])
    //   .addTo(map);

    // marker.on('dragend', (event) => {
    //   console.log(event);
    // });

    this.mapListeners(map);
  }

  mapListeners(map: mapboxgl.Map) {
    map.on('click', (event) => this.mapClick(event));

    this.map.set(map);
  }

  mapClick(event: mapboxgl.MapMouseEvent) {
    if (!this.map()) return;

    const map = this.map()!;
    const coords = event.lngLat;
    const color = '#xxxxxx'.replace(/x/g, (y) =>
      ((Math.random() * 16) | 0).toString(16)
    );

    const mapboxMarker = new mapboxgl.Marker({
      color: color,
    })
      .setLngLat(coords)
      .addTo(map);

    const newMarker: Marker = {
      id: UUIDv4(),
      mapboxMarker: mapboxMarker,
      savedPropertyId: null,
    };

    // this.markers.set([newMarker, ...this.markers()])
    this.markers.update((markers) => [newMarker, ...markers]);

    console.log(this.markers());
  }

  flyToMarker(lngLat: LngLatLike) {
    if (!this.map()) return;

    this.map()?.flyTo({
      center: lngLat,
    });
  }

  deleteMarker(marker: Marker) {
    if (!this.map()) return;

    marker.mapboxMarker.remove();

    if (marker.savedPropertyId) {
      this.propertiesService.removeHouse(marker.savedPropertyId);
    }

    this.markers.set(this.markers().filter((m) => m.id !== marker.id));

    if (this.selectedMarker()?.id === marker.id) {
      this.closeForm();
    }
  }

  selectMarker(marker: Marker) {
    this.selectedMarker.set(marker);
    this.markerForm.set({ name: '', description: '', price: 0, tags: '' });
    this.saveModal()?.nativeElement.showModal();
  }

  closeForm() {
    this.saveModal()?.nativeElement.close();
    this.selectedMarker.set(null);
  }

  updateFormField<K extends keyof MarkerForm>(field: K, value: MarkerForm[K]) {
    this.markerForm.set({ ...this.markerForm(), [field]: value });
  }

  saveMarkerAsProperty() {
    const marker = this.selectedMarker();
    const form = this.markerForm();
    if (!marker || !form.name.trim()) return;

    const lngLat = marker.mapboxMarker.getLngLat();

    const propertyId = this.propertiesService.addHouse({
      name: form.name,
      description: form.description,
      price: form.price,
      lngLat: { lng: lngLat.lng, lat: lngLat.lat },
      tags: form.tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    });

    this.markers.update((markers) =>
      markers.map((m) =>
        m.id === marker.id ? { ...m, savedPropertyId: propertyId } : m
      )
    );

    this.closeForm();
  }
}
