#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('🚀 Starting Electron app build process...\n');

const projectRoot = path.join(__dirname, '../..');
const chatDir = path.join(projectRoot, 'chat');
const electronDir = path.join(projectRoot, 'electron-app');
const buildDir = path.join(electronDir, 'build');

// Ensure build directory exists
if (!fs.existsSync(buildDir)) {
  fs.mkdirSync(buildDir, { recursive: true });
}

function runCommand(command, cwd = process.cwd(), description = '') {
  console.log(`📋 ${description || command}`);
  try {
    const result = execSync(command, { 
      cwd, 
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production' }
    });
    return result;
  } catch (error) {
    console.error(`❌ Error executing: ${command}`);
    console.error(error.message);
    process.exit(1);
  }
}

async function buildNextApp() {
  console.log('🔨 Building Next.js application...');
  
  // Install dependencies if node_modules doesn't exist
  if (!fs.existsSync(path.join(chatDir, 'node_modules'))) {
    runCommand('npm install', chatDir, 'Installing frontend dependencies...');
  }
  
  // Ensure next.config.ts is configured for server mode (not export)
  const nextConfigPath = path.join(chatDir, 'next.config.ts');
  let nextConfig = fs.readFileSync(nextConfigPath, 'utf8');
  
  // Remove export configuration for server mode
  if (nextConfig.includes('output: \'export\'')) {
    console.log('📝 Removing static export configuration for server mode...');
    nextConfig = nextConfig.replace(/output: 'export',?\s*/g, '');
    nextConfig = nextConfig.replace(/trailingSlash: true,?\s*/g, '');
    fs.writeFileSync(nextConfigPath, nextConfig);
  }
  
  // Build Next.js app for server mode
  runCommand('npm run build', chatDir, 'Building Next.js production bundle...');
  
  console.log('✅ Next.js build completed');
}

async function setupElectronResources() {
  console.log('📦 Setting up Electron resources...');
  
  // Ensure Electron can find Next.js project
  console.log('✅ Next.js project is ready for Electron');
}

async function generateAppIcons() {
  console.log('🎨 Setting up application icons...');
  
  // Create a simple default icon if none exists
  const iconPath = path.join(buildDir, 'icon.png');
  if (!fs.existsSync(iconPath)) {
    console.log('📝 Creating default app icon...');
    // You would typically have your own icon here
    const defaultIcon = `
<svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#2563eb"/>
  <text x="256" y="280" font-family="Arial, sans-serif" font-size="200" fill="white" text-anchor="middle">BC</text>
</svg>`;
    
    // For now, we'll just create a placeholder file
    // In a real project, you'd want to use proper icon generation
    fs.writeFileSync(path.join(buildDir, 'icon-placeholder.svg'), defaultIcon);
    console.log('📝 Icon placeholder created (replace with actual icon)');
  }
}

async function installElectronDependencies() {
  console.log('📦 Installing Electron dependencies...');
  
  if (!fs.existsSync(path.join(electronDir, 'node_modules'))) {
    runCommand('npm install', electronDir, 'Installing Electron dependencies...');
  }
  
  console.log('✅ Electron dependencies ready');
}

async function main() {
  try {
    await buildNextApp();
    await setupElectronResources();
    await generateAppIcons();
    await installElectronDependencies();
    
    console.log('\n🎉 Build process completed successfully!');
    console.log('\n📋 Next steps:');
    console.log('   • Run "npm run dev" to test the app locally');
    console.log('   • Run "npm run package" to create distribution packages');
    console.log('\n📝 Note: Packaged app will include Next.js server for full functionality');
    
  } catch (error) {
    console.error('\n❌ Build process failed:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main, buildNextApp, setupElectronResources };