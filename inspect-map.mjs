import { chromium } from 'playwright';

async function inspectMap() {
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();
  
  // Listen for console messages
  page.on('console', msg => console.log('CONSOLE:', msg.type(), msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
  
  // Listen for network requests
  page.on('request', req => {
    if (req.url().includes('tile.openstreetmap.org') || req.url().includes('leaflet')) {
      console.log('NETWORK REQUEST:', req.method(), req.url());
    }
  });
  page.on('response', res => {
    if (res.url().includes('tile.openstreetmap.org') || res.url().includes('leaflet')) {
      console.log('NETWORK RESPONSE:', res.status(), res.url());
    }
  });
  
  console.log('=== TESTING DEFAULT MODE (Município Completo) ===');
  await page.goto('http://localhost:3000/mapa', { waitUntil: 'networkidle', timeout: 60000 });
  
  // Wait for map to render
  await page.waitForTimeout(5000);
  
  // Check if leaflet container exists and has dimensions
  const leafletContainer = await page.$('.leaflet-container');
  if (leafletContainer) {
    const boundingBox = await leafletContainer.boundingBox();
    console.log('LEAFLET CONTAINER:', boundingBox);
    
    // Check computed styles
    const styles = await leafletContainer.evaluate(el => {
      const computed = window.getComputedStyle(el);
      return {
        width: computed.width,
        height: computed.height,
        display: computed.display,
        visibility: computed.visibility,
        zIndex: computed.zIndex,
        position: computed.position
      };
    });
    console.log('LEAFLET STYLES:', styles);
  } else {
    console.log('LEAFLET CONTAINER: NOT FOUND');
  }
  
  // Check map container parent
  const mapWrapper = await page.$('.h-\\[600px\\]');
  if (mapWrapper) {
    const boundingBox = await mapWrapper.boundingBox();
    console.log('MAP WRAPPER:', boundingBox);
  }
  
  // Check for tile images
  const tiles = await page.$$('.leaflet-tile');
  console.log('TILE COUNT:', tiles.length);
  
  // Check for map panes
  const panes = await page.$$('.leaflet-pane');
  console.log('PANE COUNT:', panes.length);
  
  // Check view mode badge
  const badge = await page.$('.absolute.bottom-4.left-4');
  if (badge) {
    const text = await badge.textContent();
    console.log('VIEW MODE BADGE:', text);
  }
  
  // Take screenshot
  await page.screenshot({ path: 'map-municipio.png', fullPage: true });
  console.log('Screenshot saved: map-municipio.png');
  
  // Test Rio Carangola mode
  console.log('\n=== TESTING RIO CARANGOLA MODE ===');
  // Click the view mode toggle button
  const carangolaButton = await page.$('button:has-text("Rio Carangola")');
  if (!carangolaButton) {
    // Try to find by the view mode selector
    const viewModeSelector = await page.$('.absolute.top-4.right-4');
    if (viewModeSelector) {
      // Click the radio/input for carangola
      const carangolaInput = await page.$('input[value="carangola"]');
      if (carangolaInput) {
        await carangolaInput.click();
      }
    }
  } else {
    await carangolaButton.click();
  }
  
  await page.waitForTimeout(3000);
  
  // Check if leaflet container exists and has dimensions
  const leafletContainer2 = await page.$('.leaflet-container');
  if (leafletContainer2) {
    const boundingBox = await leafletContainer2.boundingBox();
    console.log('LEAFLET CONTAINER (CARANGOLA):', boundingBox);
  }
  
  // Check view mode badge
  const badge2 = await page.$('.absolute.bottom-4.left-4');
  if (badge2) {
    const text = await badge2.textContent();
    console.log('VIEW MODE BADGE (CARANGOLA):', text);
  }
  
  // Check tile count in carangola mode
  const tiles2 = await page.$$('.leaflet-tile');
  console.log('TILE COUNT (CARANGOLA):', tiles2.length);
  
  // Take screenshot
  await page.screenshot({ path: 'map-carangola.png', fullPage: true });
  console.log('Screenshot saved: map-carangola.png');
  
  // Test flood event layer 404 handling
  console.log('\n=== CHECKING FLOOD EVENT ERROR HANDLING ===');
  const errorMsg = await page.$('.fixed.bottom-4.right-4');
  if (errorMsg) {
    const text = await errorMsg.textContent();
    console.log('TOAST ERROR:', text);
  }
  
  await page.waitForTimeout(2000);
  
  await browser.close();
}

inspectMap().catch(console.error);