import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'dead-zone-3d-singlefile.html'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
