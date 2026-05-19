const request = require('supertest');
const app = require('../app');
const { setupDB, teardownDB } = require('./setup');

beforeAll(async () => { await setupDB(); });
afterAll(async () => { await teardownDB(); });

describe('Projets — /api/projects', () => {
  let token = '';
  let adminId = '';
  let createdProjectId = '';

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ahmed@prosmart.tn', password: 'password123' });
    token = res.body.token;
    adminId = res.body.user?.id || res.body.user?._id;
  });

  describe('GET /api/projects', () => {
    it('retourne la liste des projets', async () => {
      const res = await request(app)
        .get('/api/projects')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('refuse avec un token invalide', async () => {
      const res = await request(app)
        .get('/api/projects')
        .set('Authorization', 'Bearer tokeninvalide');

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/projects', () => {
    it('crée un projet avec succès', async () => {
      const res = await request(app)
        .post('/api/projects')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Projet Test Integration',
          shortCode: 'PTI',
          description: 'Projet créé par les tests automatisés',
          status: 'Planifié',
          manager: adminId,
          deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.name).toBe('Projet Test Integration');
      createdProjectId = res.body.data._id;
    });
  });

  describe('GET /api/projects/:id', () => {
    it('retourne un projet par son ID', async () => {
      if (!createdProjectId) return;
      const res = await request(app)
        .get(`/api/projects/${createdProjectId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data._id).toBe(createdProjectId);
    });
  });

  describe('PUT /api/projects/:id', () => {
    it('met à jour le statut d\'un projet', async () => {
      if (!createdProjectId) return;
      const res = await request(app)
        .put(`/api/projects/${createdProjectId}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'En cours' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('En cours');
    });
  });

  describe('DELETE /api/projects/:id', () => {
    it('supprime un projet existant', async () => {
      if (!createdProjectId) return;
      const res = await request(app)
        .delete(`/api/projects/${createdProjectId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('GET /api/projects/stats/overview', () => {
    it('retourne les statistiques des projets', async () => {
      const res = await request(app)
        .get('/api/projects/stats/overview')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('total');
      expect(res.body.data).toHaveProperty('enCours');
    });
  });
});
