const fs = require('fs');
const path = require('path');

try {
  const pkgPath = path.join(__dirname, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  
  pkg.displayName = "PromptGit";
  pkg.name = "promptgit";
  
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2), 'utf8');
  console.log('[PromptGit] package.json updated with final display name: PromptGit');
} catch (err) {
  console.error('Failed to update name: ', err);
}