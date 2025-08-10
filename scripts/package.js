#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

// Parse command line arguments
const args = process.argv.slice(2);
const platformArg = args.find(arg => arg.startsWith('--platform='));
const targetPlatform = platformArg ? platformArg.split('=')[1] : process.platform;

console.log(`📦 Starting packaging process for platform: ${targetPlatform}\n`);

const electronDir = path.join(__dirname, '..');
const distDir = path.join(electronDir, 'dist');

function runCommand(command, cwd = process.cwd(), description = '') {
  console.log(`📋 ${description || command}`);
  try {
    const result = execSync(command, { 
      cwd, 
      stdio: 'inherit',
      env: { ...process.env }
    });
    return result;
  } catch (error) {
    console.error(`❌ Error executing: ${command}`);
    console.error(error.message);
    process.exit(1);
  }
}

function getPlatformTargets(platform) {
  switch (platform) {
    case 'win32':
    case 'windows':
      return '--win';
    case 'darwin':
    case 'mac':
      return '--mac';
    case 'linux':
      return '--linux';
    case 'all':
      return '--win --mac --linux';
    default:
      // Auto-detect current platform
      return process.platform === 'win32' ? '--win' :
             process.platform === 'darwin' ? '--mac' : '--linux';
  }
}

async function prebuildCheck() {
  console.log('🔍 Running pre-build checks...');
  
  // Check if build exists
  const buildDir = path.join(electronDir, 'build', 'nextjs-export');
  if (!fs.existsSync(buildDir)) {
    console.log('🔨 Build not found, running build process first...');
    runCommand('npm run build', electronDir, 'Building application...');
  }
  
  // Check dependencies
  if (!fs.existsSync(path.join(electronDir, 'node_modules'))) {
    runCommand('npm install', electronDir, 'Installing dependencies...');
  }
  
  console.log('✅ Pre-build checks completed');
}

async function cleanPreviousBuilds() {
  console.log('🧹 Cleaning previous builds...');
  
  if (fs.existsSync(distDir)) {
    runCommand(`rimraf "${distDir}"`, electronDir, 'Removing previous dist folder...');
  }
  
  console.log('✅ Previous builds cleaned');
}

async function packageApplication() {
  console.log(`📦 Packaging application for ${targetPlatform}...`);
  
  const targets = getPlatformTargets(targetPlatform);
  const command = `electron-builder ${targets}`;
  
  runCommand(command, electronDir, `Creating ${targetPlatform} packages...`);
  
  console.log('✅ Packaging completed');
}

function showPackageInfo() {
  console.log('\n📊 Package Information:');
  console.log('═══════════════════════════════════════');
  
  if (fs.existsSync(distDir)) {
    const files = fs.readdirSync(distDir);
    files.forEach(file => {
      const filePath = path.join(distDir, file);
      const stats = fs.statSync(filePath);
      const sizeInMB = (stats.size / (1024 * 1024)).toFixed(2);
      console.log(`📄 ${file} (${sizeInMB} MB)`);
    });
  }
  
  console.log('═══════════════════════════════════════');
  console.log(`📁 Output directory: ${distDir}`);
}

function showPostPackageInstructions() {
  console.log('\n🎉 Packaging completed successfully!');
  console.log('\n📋 Distribution packages created:');
  
  const packageJson = JSON.parse(fs.readFileSync(path.join(electronDir, 'package.json')));
  const appName = packageJson.build.productName || packageJson.name;
  const version = packageJson.version;
  
  console.log(`   • Application: ${appName} v${version}`);
  console.log(`   • Platform: ${targetPlatform}`);
  console.log(`   • Output: ${distDir}`);
  
  console.log('\n🚀 Next steps:');
  console.log('   • Test the packaged application');
  console.log('   • Distribute to users');
  console.log('   • Set up auto-updater (if needed)');
}

async function main() {
  try {
    await prebuildCheck();
    await cleanPreviousBuilds();
    await packageApplication();
    showPackageInfo();
    showPostPackageInstructions();
    
  } catch (error) {
    console.error('\n❌ Packaging process failed:', error.message);
    console.error('\nTroubleshooting tips:');
    console.error('   • Check if all dependencies are installed');
    console.error('   • Verify that the build process completed successfully');
    console.error('   • Check platform-specific requirements');
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };