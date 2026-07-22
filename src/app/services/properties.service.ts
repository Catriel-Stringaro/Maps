import { Injectable, signal } from '@angular/core';
import { v4 as uuid } from 'uuid';
import { HouseProperty } from '../models/house-property.model';

@Injectable({ providedIn: 'root' })
export class PropertiesService {
  houses = signal<HouseProperty[]>([]);

  addHouse(house: Omit<HouseProperty, 'id'>): string {
    const id = uuid();
    this.houses.update((houses) => [{ id, ...house }, ...houses]);
    return id;
  }

  removeHouse(id: string) {
    this.houses.update((houses) => houses.filter((house) => house.id !== id));
  }
}
