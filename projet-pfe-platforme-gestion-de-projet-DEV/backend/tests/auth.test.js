const request = require('supertest');
const app = require('../app');
const { setupDB, teardownDB } = require('./setup');

beforeAll(async () => { await setupDB(); });
afterAll(async () => { await teardownDB(); });

describe('Auth — /api/auth', () => {
  const testEmail = `test_${Date.now()}@prosmart.test`;
  const testPassword = 'Test1234!';
  let authToken = '';

  describe('POST /api/auth/register', () => {
    it('crée un nouveau compte avec succès', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ firstName: 'Test', lastName: 'User', email: testEmail, password: testPassword, role: 'Membre' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
    });

    it('refuse un email déjà utilisé', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ firstName: 'Test', lastName: 'User', email: testEmail, password: testPassword, role: 'Membre' });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('POST /api/auth/login', () => {
    it('connecte un utilisateur avec les bons identifiants', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.token).toBeDefined();
      authToken = res.body.token;
    });

    it('refuse un mauvais mot de passe', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: 'mauvais' });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('refuse un email inexistant', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'inexistant_xyz@test.com', password: testPassword });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('retourne le profil avec un token valide', async () => {
      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: testEmail, password: testPassword });
      const token = loginRes.body.token;

      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('refuse avec un token invalide', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', 'Bearer tokeninvalide123');

      expect(res.status).toBe(401);
    });
  });
});
