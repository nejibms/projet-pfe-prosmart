const request = require('supertest');
const app = require('../app');
const { setupDB, teardownDB } = require('./setup');

beforeAll(async () => { await setupDB(); });
afterAll(async () => { await teardownDB(); });

describe('Tâches — /api/tasks', () => {
  let token = '';
  let projectId = '';
  let createdTaskId = '';

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ahmed@prosmart.tn', password: 'password123' });
    token = res.body.token;

    const projRes = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${token}`);
    projectId = projRes.body.data?.[0]?._id;
  });

  describe('GET /api/tasks', () => {
    it('retourne la liste des tâches', async () => {
      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('refuse avec un token invalide', async () => {
      const res = await request(app)
        .get('/api/tasks')
        .set('Authorization', 'Bearer tokeninvalide');

      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/tasks', () => {
    it('crée une tâche avec succès', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Tâche Test Intégration',
          description: 'Tâche créée automatiquement',
          status: 'todo',
          priority: 'Moyenne',
          category: 'Dev',
          project: projectId,
          deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('Tâche Test Intégration');
      createdTaskId = res.body.data._id;
    });
  });

  describe('PUT /api/tasks/:id/status', () => {
    it('met à jour le statut d\'une tâche', async () => {
      if (!createdTaskId) return;
      const res = await request(app)
        .put(`/api/tasks/${createdTaskId}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status: 'inprogress' });

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('inprogress');
    });
  });

  describe('PUT /api/tasks/:id/progress', () => {
    it('met à jour l\'avancement d\'une tâche', async () => {
      if (!createdTaskId) return;
      const res = await request(app)
        .put(`/api/tasks/${createdTaskId}/progress`)
        .set('Authorization', `Bearer ${token}`)
        .send({ progress: 50 });

      expect(res.status).toBe(200);
      expect(res.body.data.progress).toBe(50);
    });
  });

  describe('DELETE /api/tasks/:id', () => {
    it('supprime une tâche existante', async () => {
      if (!createdTaskId) return;
      const res = await request(app)
        .delete(`/api/tasks/${createdTaskId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });
  });

  describe('GET /api/tasks/stats/overview', () => {
    it('retourne les statistiques des tâches', async () => {
      const res = await request(app)
        .get('/api/tasks/stats/overview')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('total');
      expect(res.body.data).toHaveProperty('todo');
      expect(res.body.data).toHaveProperty('done');
    });
  });
});
