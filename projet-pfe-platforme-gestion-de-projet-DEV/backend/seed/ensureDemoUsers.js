const User = require('../models/User');

const demoUsers = [
  { firstName: 'Ahmed', lastName: 'Mansouri', email: 'ahmed@prosmart.tn', role: 'Administrateur' },
  { firstName: 'Sarah', lastName: 'Ben Ali', email: 'sarah@prosmart.tn', role: 'Chef projet' },
  { firstName: 'Karim', lastName: 'Mekki', email: 'karim@prosmart.tn', role: 'Développeur' },
  { firstName: 'Direction', lastName: 'ProSmart', email: 'direction@prosmart.tn', role: 'Direction' }
];

const ensureDemoUsers = async () => {
  for (const user of demoUsers) {
    const exists = await User.findOne({ email: user.email });
    if (exists) continue;

    await User.create({
      ...user,
      password: 'password123',
      skills: [],
      workload: 0,
      status: 'active'
    });
  }
};

module.exports = ensureDemoUsers;
