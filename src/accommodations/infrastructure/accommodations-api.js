import { BaseApi } from '../../shared/infrastructure/base-api.js';
export class AccommodationsApi extends BaseApi {
  search(params) { return this.http.get('/rooms/search', { params, public: true }); }
  vr(id) { return this.http.get('/rooms/' + id + '/vr', { public: true }); }
  tour(id) { return this.http.get('/rooms/' + id + '/tour', { public: true }); }
  layoutCatalog() { return this.http.get('/rooms/layout/catalog', { public: true }); }
  exploration(id) { return this.http.get('/rooms/' + id + '/exploration'); }
  previewExploration(id, payload) { return this.http.post('/rooms/' + id + '/exploration/preview', payload); }
  saveExploration(id, payload) { return this.http.put('/rooms/' + id + '/exploration', payload); }
  hotels() { return this.http.get('/hotels'); }
  rooms() { return this.http.get('/rooms'); }
  room(id) { return this.http.get('/rooms/' + id); }
  types() { return this.http.get('/room-types'); }
  categories() { return this.http.get('/accommodations/options/categories'); }
  amenities() { return this.http.get('/accommodations/options/amenities'); }
}
