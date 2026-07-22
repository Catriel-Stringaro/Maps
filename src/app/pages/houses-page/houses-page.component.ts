import { Component, inject } from '@angular/core';
import { MiniMapComponent } from '../../maps/components/mini-map/mini-map.component';
import { PropertiesService } from '../../services/properties.service';

@Component({
  selector: 'app-houses-page',
  imports: [MiniMapComponent],
  templateUrl: './houses-page.component.html',
})
export class HousesPageComponent {
  propertiesService = inject(PropertiesService);
  houses = this.propertiesService.houses;
}
