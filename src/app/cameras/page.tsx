'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { CameraStation, RoiSelection, WaterLevelReading, CalibrationPoint, CAMERA_READING_DISCLAIMER } from '@/types/cameraReading';
import { processCameraImage, fileToImageData, viewportToImageCoords, calibrateRuler } from '@/lib/cameraReading';

export default function CamerasPage() {
  const [cameras, setCameras] = useState<CameraStation[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<CameraStation | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [roi, setRoi] = useState<RoiSelection | null>(null);
  const [isSelectingRoi, setIsSelectingRoi] = useState(false);
  const [roiStart, setRoiStart] = useState<{ x: number; y: number } | null>(null);
  const [reading, setReading] = useState<WaterLevelReading | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDisclaimer, setShowDisclaimer] = useState(true);
  const [calibrationPoints, setCalibrationPoints] = useState<CalibrationPoint[]>([]);
  const [manualWaterLineViewportY, setManualWaterLineViewportY] = useState<number | null>(null);
  const [referenceLevelCm, setReferenceLevelCm] = useState<number | null>(null);
  const [savedReadings, setSavedReadings] = useState<WaterLevelReading[]>([]);
  const [showYoutubePlayer, setShowYoutubePlayer] = useState(false);
  const [activeTab, setActiveTab] = useState<'upload' | 'calibration' | 'detection' | 'history'>('upload');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const loadCameras = useCallback(async () => {
    try {
      const res = await fetch('/api/cameras');
      const data = await res.json();
      setCameras(data.cameras);
    } catch {
      setError('Falha ao carregar câmeras');
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCameras();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCameras]);

  const handleCameraSelect = useCallback(async (camera: CameraStation) => {
    setSelectedCamera(camera);
    setImageFile(null);
    setImagePreview(null);
    setRoi(null);
    setReading(null);
    setCalibrationPoints([]);
    setManualWaterLineViewportY(null);
    setReferenceLevelCm(null);
    setError(null);
    setShowYoutubePlayer(!!camera.youtubeVideoId);
    
    // Fetch saved readings for this camera
    try {
      const response = await fetch(`/api/cameras/${camera.id}/readings?limit=20`);
      if (response.ok) {
        const data = await response.json();
        setSavedReadings(data.readings || []);
      }
    } catch (err) {
      console.error('Error fetching readings:', err);
    }
  }, []);

  const handleYoutubePlayerToggle = useCallback(() => {
    setShowYoutubePlayer(prev => !prev);
  }, []);

  const captureLiveFrame = useCallback(async () => {
    if (!selectedCamera) return;
    setIsProcessing(true);
    setError(null);
    try {
      const response = await fetch(`/api/cameras/${selectedCamera.id}/capture`, { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.details || data.error || 'Falha na captura');
      const binary = atob(data.imageBase64);
      const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
      const file = new File([bytes], `live-${selectedCamera.id}-${Date.now()}.jpg`, { type: data.mimeType });
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setRoi(null);
      setReading(null);
      setActiveTab('upload');
    } catch (captureError) {
      setError(captureError instanceof Error ? captureError.message : 'Falha ao capturar a transmissão');
    } finally {
      setIsProcessing(false);
    }
  }, [selectedCamera]);

  const handleImageUpload = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
      setRoi(null);
      setReading(null);
      setError(null);
    }
  }, []);

  const handleCanvasMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isSelectingRoi || !selectedCamera) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setRoiStart({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  }, [isSelectingRoi, selectedCamera]);

  const handleCanvasMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isSelectingRoi || !roiStart) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const width = x - roiStart.x;
    const height = y - roiStart.y;
    if (width > 10 && height > 10) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      setRoi({
        id: `roi-${Date.now()}`,
        imageId: imageFile?.name || `img-${Date.now()}`,
        createdAt: new Date().toISOString(),
        x: Math.min(roiStart.x, x) / canvas.width,
        y: Math.min(roiStart.y, y) / canvas.height,
        width: Math.abs(width) / canvas.width,
        height: Math.abs(height) / canvas.height,
      });
    }
  }, [isSelectingRoi, roiStart, imageFile]);

  const handleCanvasMouseUp = useCallback(() => {
    setRoiStart(null);
  }, []);

  const handleCalibrationClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!roi || !imageFile) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewportX = e.clientX - rect.left;
    const viewportY = e.clientY - rect.top;
    
    // Convert viewport coordinates to image coordinates
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    
    const scaleX = img.naturalWidth / canvas.width;
    const scaleY = img.naturalHeight / canvas.height;
    
    const imageX = viewportX * scaleX;
    const imageY = viewportY * scaleY;
    
    // Convert to ROI-relative coordinates for the processing function
    const roiXOffset = Math.round(roi.x * img.naturalWidth);
    const roiYOffset = Math.round(roi.y * img.naturalHeight);
    const roiX = imageX - roiXOffset;
    const roiY = imageY - roiYOffset;
    
    // Prompt for real-world value
    const label = prompt('Digite o valor real deste ponto na régua (em cm):');
    if (label === null) return;
    
    const realValueCm = parseFloat(label);
    if (isNaN(realValueCm)) {
      alert('Valor inválido. Digite um nàºmero.');
      return;
    }
    
    const newPoint: CalibrationPoint = {
      x: roiX,
      y: roiY,
      label: `${realValueCm}cm`,
      realValueCm,
    };
    
    setCalibrationPoints(prev => [...prev, newPoint]);
  }, [roi, imageFile]);

  const handleWaterLineClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!roi || !imageFile) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewportY = e.clientY - rect.top;
    setManualWaterLineViewportY(viewportY);
  }, [roi, imageFile]);

  const handleProcessImage = useCallback(async () => {
    if (!imageFile || !roi || !selectedCamera) return;
    
    setIsProcessing(true);
    setError(null);
    
    try {
      // Use manual calibration points if available (>= 2 points), otherwise use mock
      let rulerReference;
      if (calibrationPoints.length >= 2) {
        const img = imgRef.current;
        const canvas = canvasRef.current;
        if (!img || !canvas) {
          throw new Error('Imagem ou canvas nào disponíveis');
        }
        
        rulerReference = {
          id: 'ruler-ref-manual',
          cameraId: selectedCamera.id,
          calibrationPoints: calibrationPoints.map(pt => ({
            x: pt.x,
            y: pt.y,
            label: pt.label,
            realValueCm: pt.realValueCm,
          })),
          realWorldValues: calibrationPoints.map(pt => pt.realValueCm),
          imageWidth: img.naturalWidth,
          imageHeight: img.naturalHeight,
          geometryVerified: true,
          verificationNotes: 'Calibraçào manual do usuário',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      } else {
        // Mock ruler reference - fallback
        rulerReference = {
          id: 'ruler-ref-1',
          cameraId: selectedCamera.id,
          calibrationPoints: [
            { x: 0.2, y: 0.8, label: '100cm', realValueCm: 100 },
            { x: 0.2, y: 0.5, label: '200cm', realValueCm: 200 },
            { x: 0.2, y: 0.2, label: '300cm', realValueCm: 300 },
          ],
          realWorldValues: [100, 200, 300],
          imageWidth: 1920,
          imageHeight: 1080,
          geometryVerified: true,
          verificationNotes: 'Calibraçào de exemplo',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      }
      
      const result = await processCameraImage(imageFile, roi, rulerReference, undefined, {
        manualCalibrationPoints: calibrationPoints.map(pt => ({
          viewportX: pt.viewportX ?? 0,
          viewportY: pt.viewportY ?? 0,
          realValueCm: pt.realValueCm,
          label: pt.label,
        })),
        referenceLevelCm: referenceLevelCm ?? undefined,
        viewportWidth: canvasRef.current?.width,
        viewportHeight: canvasRef.current?.height,
      });
      setReading(result);
      
      // Save reading to database via API
      if (result) {
        try {
          // Convert cm to meters for API
          const waterLevelMeters = result.estimatedLevelCm !== null ? result.estimatedLevelCm / 100 : 0;
          
          const response = await fetch(`/api/cameras/${selectedCamera.id}/readings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              waterLevelMeters,
              confidence: result.waterLineConfidence,
              annotatedImageBase64: '', // Would need to generate annotated image
              calibrationPoints: calibrationPoints.map(pt => ({
                x: pt.x,
                y: pt.y,
                label: pt.label,
                realValueCm: pt.realValueCm,
                viewportX: pt.viewportX,
                viewportY: pt.viewportY,
                createdAt: pt.createdAt,
              })),
              referenceLevelCm: referenceLevelCm,
              timestamp: result.processedAt,
            }),
          });
          
          if (response.ok) {
            const data = await response.json();
            setSavedReadings(prev => [data.reading, ...prev]);
          } else {
            console.error('Failed to save reading:', await response.text());
          }
        } catch (saveError) {
          console.error('Error saving reading:', saveError);
        }
      }
    } catch (err) {
      setError('Erro ao processar imagem');
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  }, [imageFile, roi, selectedCamera, calibrationPoints, referenceLevelCm]);

  const drawRoiOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !roi) return;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    ctx.drawImage(img, 0, 0);
    
    // Draw ROI rectangle
    if (roi) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 4]);
      ctx.strokeRect(
        roi.x * canvas.width,
        roi.y * canvas.height,
        roi.width * canvas.width,
        roi.height * canvas.height
      );
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
      ctx.fillRect(
        roi.x * canvas.width,
        roi.y * canvas.height,
        roi.width * canvas.width,
        roi.height * canvas.height
      );
    }
    
    // Draw calibration points
    if (calibrationPoints.length > 0) {
      calibrationPoints.forEach((point, index) => {
        const x = roi.x * canvas.width + point.x;
        const y = roi.y * canvas.height + point.y;
        
        // Draw point circle
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, 2 * Math.PI);
        ctx.fillStyle = '#3b82f6';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Draw point number
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText((index + 1).toString(), x, y);
        
        // Draw label
        ctx.fillStyle = '#1e40af';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(point.label, x, y - 14);
      });
    }
    
    // Draw manual water line indicator
    if (manualWaterLineViewportY !== null && activeTab === 'detection') {
      const canvas = canvasRef.current;
      const img = imgRef.current;
      if (!canvas || !img) return;
      
      const scaleY = img.naturalHeight / canvas.height;
      const imageY = manualWaterLineViewportY * scaleY;
      
      ctx.beginPath();
      ctx.moveTo(0, imageY);
      ctx.lineTo(canvas.width, imageY);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      
      // Label
      ctx.fillStyle = '#166534';
      ctx.font = '12px sans-serif';
      ctx.fillText('Linha d\'água manual', 10, imageY - 5);
    }
  }, [roi, calibrationPoints, manualWaterLineViewportY, activeTab]);

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-8">
      {/* Disclaimer Banner */}
      {showDisclaimer && (
        <div className="mb-6 p-4 bg-red-50 border-2 border-red-200 rounded-lg" role="alert">
          <div className="flex items-start gap-3">
            <svg className="w-6 h-6 text-red-600 mt-0.5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <div>
              <h3 className="text-lg font-semibold text-red-800">{CAMERA_READING_DISCLAIMER.title}</h3>
              <ul className="mt-2 text-sm text-red-700 space-y-1">
                {CAMERA_READING_DISCLAIMER.warnings.map((w, i) => (
                  <li key={i} className="flex items-start gap-2">â€¢ {w}</li>
                ))}
              </ul>
              <button
                onClick={() => setShowDisclaimer(false)}
                className="mt-3 text-sm text-red-600 underline hover:text-red-800"
              >
                Entendi, ocultar aviso
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-7xl mx-auto">
        <header className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Monitoramento Experimental por câmera</h1>
          <p className="mt-2 text-gray-600">
            Leitura automática de réguas hidrométricas via processamento de imagem.
            <strong className="text-red-600"> Nào use para decisões operacionais.</strong>
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Camera List Sidebar */}
          <aside className="lg:col-span-1">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">câmeras Disponíveis</h2>
              <p className="text-sm text-gray-500 mb-4">
                Clique em uma câmera para selecionar. As câmeras sào links para fontes oficiais (prefeituras/defesas civis).
              </p>
              <div className="space-y-3 max-h-[600px] overflow-y-auto">
                {cameras.map(camera => (
                  <button
                    key={camera.id}
                    onClick={() => handleCameraSelect(camera)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      selectedCamera?.id === camera.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                    }`}
                  >
                    <h3 className="font-medium text-gray-900">{camera.name}</h3>
                    <p className="text-sm text-gray-500 mt-1">
                      {camera.municipality}/{camera.state} - {camera.river}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-xs text-gray-400">
                      <span className={`px-2 py-0.5 rounded ${
                        camera.status === 'online' ? 'bg-green-100 text-green-700' :
                        camera.status === 'external_link' ? 'bg-blue-100 text-blue-700' :
                        'bg-gray-100 text-gray-700'
                      }`}>
                        {camera.status}
                      </span>
                    </div>
                    <a
                      href={camera.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-block text-xs text-blue-600 hover:underline"
                    >
                      Ver fonte oficial â†’
                    </a>
                  </button>
                ))}
                </div>
              </div>
            </aside>

            {/* Selected Camera Detail */}
            <main className="lg:col-span-2">
              {selectedCamera && (
              <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-semibold text-gray-900">{selectedCamera.name}</h2>
                      <p className="text-gray-500 mt-1">
                        {selectedCamera.municipality}/{selectedCamera.state} â€¢ {selectedCamera.river}
                      </p>
                      <p className="text-sm text-gray-400 mt-2">
                        Instituiçào: {selectedCamera.institution}
                      </p>
                      <div className="mt-3 flex items-center gap-3">
                        <a
                          href={selectedCamera.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:underline"
                        >
                          Acessar fonte oficial
                        </a>
                        <a
                          href={selectedCamera.verificationSource}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-gray-500 hover:underline"
                        >
                          Ver verificaçào
                        </a>
                      </div>
                    </div>
                    <div className="text-right text-sm text-gray-500">
                      <p>Lat: {selectedCamera.latitude.toFixed(4)}</p>
                      <p>Lon: {selectedCamera.longitude.toFixed(4)}</p>
                    </div>
                  </div>
              )}

                {/* YouTube Player for cameras with video streams */}
                {selectedCamera?.youtubeVideoId && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-4">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-lg font-semibold text-gray-900">Transmissào ao Vivo (YouTube)</h3>
                      <button
                        onClick={handleYoutubePlayerToggle}
                        className={`px-3 py-1 text-sm rounded-lg transition-colors ${
                          showYoutubePlayer
                            ? 'bg-red-100 text-red-700 hover:bg-red-200'
                            : 'bg-blue-100 text-blue-700 hover:bg-blue-200'
                        }`}
                      >
                        {showYoutubePlayer ? 'Ocultar Player' : 'Mostrar Player'}
                      </button>
                    </div>
                    {showYoutubePlayer && (
                      <div className="aspect-video w-full bg-black rounded-lg overflow-hidden">
                        <iframe
                          src={`https://www.youtube.com/embed/${selectedCamera.youtubeVideoId}?autoplay=0&rel=0&modestbranding=1`}
                          title={`Transmissào ao vivo - ${selectedCamera.name}`}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          className="w-full h-full"
                          loading="lazy"
                        />
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={captureLiveFrame}
                        disabled={isProcessing}
                        className="px-3 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-50"
                      >
                        {isProcessing ? 'Capturando...' : 'Capturar frame atual'}
                      </button>
                    </div>
                    <p className="mt-2 text-sm text-gray-500">
                      A captura gera uma imagem experimental para selecionar a régua e calibrar a leitura. O servidor precisa ter yt-dlp e ffmpeg instalados.
                    </p>
                  </div>
                )}

                {/* Image Upload & ROI Selection */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4">Upload de Imagem e Seleçào de ROI</h3>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Selecionar imagem da régua
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                      />
                    </div>
                    {/* Image Preview with ROI Selection Canvas */}
                    {imageFile && imagePreview && (
                      <div className="relative">
                        <p className="text-sm text-gray-600 mb-2">
                          Clique e arraste na imagem para selecionar a área da régua (ROI)
                        </p>
                        <div className="relative border border-gray-300 rounded-lg overflow-hidden bg-gray-100">
                          <img
                            ref={imgRef}
                            src={imagePreview}
                            alt="Preview da imagem da régua"
                            className="max-w-full h-auto block"
                            onLoad={drawRoiOverlay}
                          />
                          <canvas
                            ref={canvasRef}
                            className="absolute top-0 left-0"
                            style={{ width: '100%', height: 'auto', cursor: isSelectingRoi ? 'crosshair' : 'default' }}
                            onMouseDown={handleCanvasMouseDown}
                            onMouseMove={handleCanvasMouseMove}
                            onMouseUp={handleCanvasMouseUp}
                            onMouseLeave={handleCanvasMouseUp}
                          />
                        </div>
                        {isSelectingRoi && (
                          <div className="mt-2 text-sm text-blue-600">
                            Selecionando ROI... Solte o mouse para confirmar.
                          </div>
                        )}
                        {!roi && !isSelectingRoi && (
                          <button
                            onClick={() => setIsSelectingRoi(true)}
                            className="mt-2 w-full py-2 px-4 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
                          >
                            Selecionar àrea da régua (ROI)
                          </button>
                        )}
                        {roi && (
                          <div className="mt-2 flex gap-2">
                            <button
                              onClick={() => setIsSelectingRoi(true)}
                              className="py-2 px-4 bg-yellow-600 text-white rounded-lg font-medium hover:bg-yellow-700 transition-colors"
                            >
                              Redefinir ROI
                            </button>
                            <button
                              onClick={() => setRoi(null)}
                              className="py-2 px-4 bg-gray-600 text-white rounded-lg font-medium hover:bg-gray-700 transition-colors"
                            >
                              Limpar ROI
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {roi && imageFile && (
                      <button
                        onClick={handleProcessImage}
                        disabled={isProcessing}
                        className="w-full py-3 px-4 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {isProcessing ? 'Processando...' : 'Processar Imagem e Ler régua'}
                      </button>
                    )}
                    </div>
                </div>

                {/* Tab Navigation */}
                {selectedCamera && imageFile && (
                  <div className="mb-4 border-b border-gray-200">
                    <nav className="flex gap-4 -mb-px" aria-label="Etapas do fluxo de leitura">
                      <button
                        onClick={() => setActiveTab('upload')}
                        className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === 'upload'
                            ? 'border-blue-600 text-blue-600'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                        }`}
                      >
                        1. Upload & ROI
                      </button>
                      <button
                        onClick={() => setActiveTab('calibration')}
                        disabled={!roi}
                        className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === 'calibration'
                            ? 'border-blue-600 text-blue-600'
                            : roi
                            ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            : 'border-transparent text-gray-300 cursor-not-allowed'
                        }`}
                      >
                        2. Calibraçào
                      </button>
                      <button
                        onClick={() => setActiveTab('detection')}
                        disabled={!roi || calibrationPoints.length < 2}
                        className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === 'detection'
                            ? 'border-blue-600 text-blue-600'
                            : roi && calibrationPoints.length >= 2
                            ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            : 'border-transparent text-gray-300 cursor-not-allowed'
                        }`}
                      >
                        3. Detecçào
                      </button>
                      <button
                        onClick={() => setActiveTab('history')}
                        disabled={savedReadings.length === 0}
                        className={`pb-3 px-1 border-b-2 font-medium text-sm transition-colors ${
                          activeTab === 'history'
                            ? 'border-blue-600 text-blue-600'
                            : savedReadings.length > 0
                            ? 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            : 'border-transparent text-gray-300 cursor-not-allowed'
                        }`}
                      >
                        4. Histórico
                      </button>
                    </nav>
                  </div>
                )}

                    {/* Results Display */}
                    {reading && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Resultado da Leitura</h3>
                    
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                      <div className="bg-blue-50 p-4 rounded-lg border border-blue-100">
                        <p className="text-sm text-blue-700 font-medium">Nível de àgua Estimado</p>
                        <p className="mt-1 text-3xl font-bold text-blue-900">
                          {reading.estimatedLevelCm !== null ? (reading.estimatedLevelCm / 100).toFixed(2) : 'N/A'} m
                        </p>
                      </div>
                      <div className="bg-green-50 p-4 rounded-lg border border-green-100">
                        <p className="text-sm text-green-700 font-medium">Incerteza (Â±)</p>
                        <p className="mt-1 text-3xl font-bold text-green-900">
                          Â±{reading.uncertaintyCm !== null ? (reading.uncertaintyCm / 100).toFixed(3) : 'N/A'} m
                        </p>
                      </div>
                      <div className="bg-purple-50 p-4 rounded-lg border border-purple-100">
                        <p className="text-sm text-purple-700 font-medium">Confiança</p>
                        <p className="mt-1 text-3xl font-bold text-purple-900">
                          {(reading.waterLineConfidence * 100).toFixed(1)}%
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                      <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-600">Data/Hora</p>
                        <p className="font-mono text-gray-900">
                          {new Date(reading.processedAt).toLocaleString('pt-BR')}
                        </p>
                      </div>
                      <div className="bg-gray-50 p-4 rounded-lg border border-gray-100">
                        <p className="text-sm text-gray-600">câmera</p>
                        <p className="font-mono text-gray-900">
                          {selectedCamera?.name}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h4 className="text-sm font-medium text-gray-700">Detalhes Técnicos</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Método de detecçào</p>
                          <p className="font-mono">{reading.detectionMethod}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Status</p>
                          <p className="font-mono">{reading.status}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Linha d&apos;água (px)</p>
                          <p className="font-mono">{reading.waterLineY !== null ? reading.waterLineY.toFixed(1) : 'N/A'}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Nível estimado (cm)</p>
                          <p className="font-mono">{reading.estimatedLevelCm !== null ? reading.estimatedLevelCm.toFixed(1) : 'N/A'}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Incerteza (cm)</p>
                          <p className="font-mono">{reading.uncertaintyCm !== null ? reading.uncertaintyCm.toFixed(1) : 'N/A'}</p>
                        </div>
                        <div className="bg-gray-50 p-3 rounded border border-gray-100">
                          <p className="text-gray-500">Flags de qualidade</p>
                          <p className="font-mono">{reading.qualityFlags.join(', ') || 'Nenhum'}</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                      <p className="text-sm text-yellow-800">
                        <strong>âš  Lembrete:</strong> Este é um resultado <strong>experimental</strong>. 
                        Para dados oficiais, consulte as estações telemétricas validadas da ANA/SGB/INEA.
                      </p>
                    </div>
                  </div>
            )}

                {/* Calibration Tab */}
                {activeTab === 'calibration' && roi && imageFile && imagePreview && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Calibraçào da régua</h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Clique em pelo menos 2 pontos da régua na imagem e informe os valores reais (em cm).
                    </p>

                    <div className="relative border border-gray-300 rounded-lg overflow-hidden bg-gray-100 mb-4">
                      <img
                        ref={imgRef}
                        src={imagePreview}
                        alt="Preview da imagem da régua para calibraçào"
                        className="max-w-full h-auto block"
                        onLoad={drawRoiOverlay}
                      />
                      <canvas
                        ref={canvasRef}
                        className="absolute top-0 left-0"
                        style={{ width: '100%', height: 'auto', cursor: 'crosshair' }}
                        onClick={handleCalibrationClick}
                      />
                    </div>

                    <div className="space-y-3 max-h-60 overflow-y-auto">
                      {calibrationPoints.map((point, index) => (
                        <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100">
                          <span className="w-8 h-8 flex items-center justify-center bg-blue-100 text-blue-700 rounded-full font-medium text-sm">
                            {index + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900">{point.label}</p>
                            <p className="text-xs text-gray-500">
                              Coordenadas: ({point.x.toFixed(0)}, {point.y.toFixed(0)}) &bull; Valor real: {point.realValueCm} cm
                            </p>
                          </div>
                          <button
                            onClick={() => setCalibrationPoints(prev => prev.filter((_, i) => i !== index))}
                            className="text-red-600 hover:text-red-800 text-sm font-medium"
                          >
                            Remover
                          </button>
                        </div>
                      ))}
                      {calibrationPoints.length === 0 && (
                        <p className="text-center text-gray-500 py-8">Nenhum ponto de calibraçào adicionado. Clique na imagem acima.</p>
                      )}
                    </div>

                    {calibrationPoints.length >= 2 && (
                      <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                        <p className="text-sm text-green-800">
                          <strong>âœ“ Calibraçào válida:</strong> {calibrationPoints.length} pontos definidos. Vá para a aba &ldquo;Detecçào&rdquo;.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Detection Tab */}
                {activeTab === 'detection' && roi && imageFile && calibrationPoints.length >= 2 && imagePreview && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Detecçào de Nível d&apos;àgua</h3>
                    <p className="text-sm text-gray-600 mb-4">
                      Ajuste a linha d&apos;água se necessário e processe a imagem.
                    </p>

                    <div className="relative border border-gray-300 rounded-lg overflow-hidden bg-gray-100 mb-4">
                      <img
                        ref={imgRef}
                        src={imagePreview}
                        alt="Preview da imagem para detecçào"
                        className="max-w-full h-auto block"
                        onLoad={drawRoiOverlay}
                      />
                      <canvas
                        ref={canvasRef}
                        className="absolute top-0 left-0"
                        style={{ width: '100%', height: 'auto', cursor: 'crosshair' }}
                        onClick={handleWaterLineClick}
                      />
                    </div>

                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Nível de Referência Manual (opcional, em cm) - para comparaçào
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        value={referenceLevelCm ?? ''}
                        onChange={(e) => setReferenceLevelCm(e.target.value ? parseFloat(e.target.value) : null)}
                        className="w-full max-w-xs px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Ex: 150.5"
                      />
                    </div>

                    <button
                      onClick={handleProcessImage}
                      disabled={isProcessing}
                      className="w-full py-3 px-4 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {isProcessing ? 'Processando...' : 'Detectar Nível d\'àgua'}
                    </button>
                  </div>
                )}

                {/* History Tab */}
                {activeTab === 'history' && selectedCamera && (
                  <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Histórico de Leituras</h3>
                    
                    {savedReadings.length === 0 ? (
                      <div className="text-center py-12">
                        <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <p className="mt-2 text-sm text-gray-500">Nenhuma leitura salva ainda.</p>
                        <p className="mt-1 text-xs text-gray-400">Processe uma imagem na aba &ldquo;Detecçào&rdquo; para salvar a primeira leitura.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200">
                          <thead className="bg-gray-50">
                            <tr>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Data/Hora</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nível (m)</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Incerteza (Â±m)</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Confiança</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Método</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="bg-white divide-y divide-gray-200">
                            {savedReadings.map((reading) => (
                              <tr key={reading.id} className="hover:bg-gray-50">
                                <td className="px-4 py-3 text-sm text-gray-900 font-mono">
                                  {new Date(reading.processedAt).toLocaleString('pt-BR')}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  {reading.estimatedLevelCm !== null 
                                    ? (reading.estimatedLevelCm / 100).toFixed(2) 
                                    : 'N/A'}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  {reading.uncertaintyCm !== null 
                                    ? `Â±${(reading.uncertaintyCm / 100).toFixed(3)}` 
                                    : 'N/A'}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  {(reading.waterLineConfidence * 100).toFixed(1)}%
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-blue-100 text-blue-700">
                                    {reading.detectionMethod}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-900">
                                  <span className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                                    reading.status === 'completed' ? 'bg-green-100 text-green-700' :
                                    reading.status === 'uncertain' ? 'bg-yellow-100 text-yellow-700' :
                                    reading.status === 'failed' ? 'bg-red-100 text-red-700' :
                                    'bg-gray-100 text-gray-700'
                                  }`}>
                                    {reading.status}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-sm">
                                  <button
                                    onClick={() => {
                                      setReading(reading);
                                      setActiveTab('detection');
                                    }}
                                    className="text-blue-600 hover:text-blue-900 text-sm font-medium"
                                  >
                                    Ver detalhes
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

          </main>
        </div>
      </div>
    </div>
  );
}


