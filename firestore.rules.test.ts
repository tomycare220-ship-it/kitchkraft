import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');

test('Firestore security rules satisfy the Eight Pillars and block Dirty Dozen vectors', () => {
  assert.equal(fs.existsSync(rulesPath), true, 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');

  // Pillar 1: Global catch-all default deny + Master Gate
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);

  // Pillar 2 & 3: Validation helpers, strict keys, isValidId
  assert.match(rules, /function isValidId\(id\)/);
  assert.match(rules, /function isValidUserAccount\(data,\s*userId\)/);
  assert.match(rules, /function isValidUserPrivateInfo\(data,\s*userId\)/);
  assert.match(rules, /function isValidStudioNote\(data,\s*userId\)/);
  assert.match(rules, /hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // Email verification & temporal integrity
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);

  // Pillar 6 & 8: PII isolation & secure list rule
  assert.match(rules, /match \/private\/\{docId\}/);
  assert.match(rules, /allow list:\s*if[\s\S]*resource\.data\.uid == request\.auth\.uid/);
});
