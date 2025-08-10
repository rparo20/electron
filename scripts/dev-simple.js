#!/usr/bin/env node

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('🚀 Starting simple development setup...\n');

const projectRoot = path.join(__dirname, '../..');
const chatDir = path.join(projectRoot, 'chat');

async function startNextJsDev() {
  console.log('📝 Starting Next.js development server...');
  console.log('⚠️  Please wait for "Ready" message before starting Electron\n');
  
  const nextProcess = spawn('npm', ['run', 'dev'], {
    cwd: chatDir,
    stdio: 'inherit',
    shell: true
  });
  
  nextProcess.on('error', (err) => {
    console.error('❌ Failed to start Next.js:', err.message);
  });
  
  // Don't exit when Next.js exits
  nextProcess.on('close', (code) => {
    console.log(`Next.js process exited with code ${code}`);
  });
  
  return nextProcess;
}

function cleanup() {
  console.log('\n🧹 Development server stopped');
  process.exit(0);
}

// Handle process termination
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);

async function main() {
  try {
    // Check if dependencies are installed
    const chatNodeModules = path.join(chatDir, 'node_modules');
    
    if (!fs.existsSync(chatNodeModules)) {
      console.log('📦 Installing frontend dependencies...');
      const { execSync } = require('child_process');
      execSync('npm install', { cwd: chatDir, stdio: 'inherit' });
    }
    
    await startNextJsDev();
    
    console.log('\n📋 Next Steps:');
    console.log('1. Wait for Next.js "Ready" message');
    console.log('2. In another terminal, run: cd electron-app && npm start');
    console.log('3. Or use the combined script: npm run dev');
    
  } catch (error) {
    console.error('\n❌ Development startup failed:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}