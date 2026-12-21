
/* =====================================================
   OILMAP — INDONESIA OIL REFINERY TEMPORAL WEBGIS
   Map Engine : LeafletJS
   Map Service: GeoServer WMS
   Database   : MySQL melalui PHP API
===================================================== */

/* ================= 1. KONFIGURASI ================= */

const GEOSERVER_URL = 'http://localhost:8080/geoserver/oilmap/wms';
const FEATURE_INFO_URL = 'api/geoserver-proxy.php';
const API_URL = 'api/refinery.php';

const WORKSPACE = 'oilmap';
const AVAILABLE_YEARS = ['2020', '2021', '2022'];
const DATABASE_YEARS = ['2020', '2021', '2022', '2023', '2024'];
const DEFAULT_YEAR = '2020';

const INDONESIA_VIEW = { center: [-2.5, 118], zoom: 5 };

// Target lebar tampilan peta saat titik kilang diklik: 4 km
const REFINERY_VIEW_WIDTH_METERS = 4000;


/* ================= 2. ELEMEN HALAMAN ================= */

const yearSelect = document.getElementById('yearSelect');
const activeYearElement = document.getElementById('activeYear');
const mapYearBadge = document.getElementById('mapYearBadge');
const layerStatus = document.getElementById('layerStatus');
const layerStatusText = layerStatus?.querySelector('.active-layer-text');


/* ================= 3. PETA DAN BASEMAP ================= */

const map = L.map('map', {
    ...INDONESIA_VIEW,
    minZoom: 4,
    maxZoom: 20,
    zoomControl: false
});

L.control.zoom({ position: 'topright' }).addTo(map);
L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);

L.tileLayer(
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    {
        attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
        maxNativeZoom: 19,
        maxZoom: 20
    }
).addTo(map);


/* Tombol kembali ke seluruh Indonesia */

const HomeControl = L.Control.extend({
    options: { position: 'topright' },

    onAdd() {
        const bar = L.DomUtil.create('div', 'leaflet-bar');
        const button = L.DomUtil.create('a', '', bar);

        button.href = '#';
        button.title = 'Tampilkan seluruh Indonesia';
        button.setAttribute('role', 'button');
        button.setAttribute('aria-label', button.title);
        button.innerHTML = '<i class="bi bi-house"></i>';

        L.DomEvent.disableClickPropagation(bar);

        L.DomEvent.on(button, 'click', event => {
            L.DomEvent.preventDefault(event);
            map.setView(INDONESIA_VIEW.center, INDONESIA_VIEW.zoom);
        });

        return bar;
    }
});

new HomeControl().addTo(map);


/* ================= 4. LAYER TEMPORAL WMS ================= */

function setLayerStatus(hasError) {
    if (!layerStatus || !layerStatusText) return;

    layerStatus.classList.toggle('is-error', hasError);
    layerStatusText.textContent = hasError
        ? 'Layer gagal dimuat'
        : 'Kilang Minyak';
}

function createRefineryLayer(year) {
    const layer = L.tileLayer.wms(GEOSERVER_URL, {
        layers: `${WORKSPACE}:refinery_${year}`,
        format: 'image/png',
        transparent: true,
        version: '1.1.0',
        attribution: 'OILMAP GeoServer'
    });

    let failed = false;

    layer.on('loading', () => failed = false);

    layer.on('tileerror', () => {
        failed = true;
        setLayerStatus(true);
    });

    layer.on('load', () => setLayerStatus(failed));

    return layer;
}

const refineryLayers = Object.fromEntries(
    AVAILABLE_YEARS.map(year => [year, createRefineryLayer(year)])
);

let activeYear = DEFAULT_YEAR;


/* ================= 5. PERGANTIAN TAHUN PETA ================= */

let featureRequest = null;

function cancelFeatureRequest() {
    featureRequest?.abort();
    featureRequest = null;
}

function updateTemporalLayer(selectedYear) {
    if (!AVAILABLE_YEARS.includes(selectedYear)) {
        console.error('Tahun peta tidak valid:', selectedYear);
        return;
    }

    cancelFeatureRequest();
    map.closePopup();

    if (map.hasLayer(refineryLayers[activeYear])) {
        map.removeLayer(refineryLayers[activeYear]);
    }

    activeYear = selectedYear;
    setLayerStatus(false);
    refineryLayers[activeYear].addTo(map);

    if (yearSelect) yearSelect.value = activeYear;
    if (activeYearElement) activeYearElement.textContent = activeYear;
    if (mapYearBadge) mapYearBadge.textContent = `YEAR ${activeYear}`;
}

yearSelect?.addEventListener('change', () => {
    updateTemporalLayer(yearSelect.value);
});

function refreshMapLayers() {
    cancelFeatureRequest();
    map.closePopup();

    const timestamp = Date.now();

    AVAILABLE_YEARS.forEach(year => {
        refineryLayers[year].setParams({ refresh: timestamp });
    });
}


/* ================= 6. FUNGSI FORMAT ================= */

function escapeHTML(value) {
    const entities = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    };

    return String(value).replace(/[&<>"']/g, character => entities[character]);
}

function isEmpty(value) {
    return value === null || value === undefined || String(value).trim() === '';
}

function textOrDefault(value) {
    return isEmpty(value) ? 'Tidak tersedia' : String(value);
}

function formatCapacity(value) {
    if (isEmpty(value)) return 'Tidak tersedia';

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toLocaleString('id-ID')} BPSD`
        : String(value);
}

function formatProduction(value) {
    if (isEmpty(value)) return 'Tidak tersedia';

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toLocaleString('id-ID', { maximumFractionDigits: 2 })} ton/tahun`
        : String(value);
}

function featureYear(value) {
    if (isEmpty(value)) return null;

    const text = String(value).trim();

    if (/^\d{4}$/.test(text)) return text;

    if (!/^\d{4}-(01-01|12-31)(T[\d:.]+)?Z?$/.test(text)) return text;

    const date = new Date(`${text.slice(0, 10)}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);

    return String(date.getUTCFullYear());
}


/* ================= 7. POPUP PETA ================= */

function formatCoordinates(feature) {
    let { latitude, longitude } = feature.properties;

    if (isEmpty(latitude) || isEmpty(longitude)) {
        if (feature.geometry?.type !== 'Point') return 'Tidak tersedia';

        const [x, y] = feature.geometry.coordinates;
        const latlng = L.CRS.EPSG3857.unproject(L.point(x, y));

        latitude = latlng.lat;
        longitude = latlng.lng;
    }

    return `${Number(latitude).toFixed(5)}, ${Number(longitude).toFixed(5)}`;
}

function createFeatureHTML(feature) {
    const data = feature.properties;
    const year = featureYear(data.tahun);

    const warning = year === activeYear ? '' : `
        <p class="text-warning">
            <strong>Periksa data:</strong>
            tahun fitur tidak sama dengan layer ${activeYear}.
        </p>`;

    const rows = [
        ['Provinsi', textOrDefault(data.provinsi)],
        ['Kabupaten', textOrDefault(data.kabupaten)],
        ['Koordinat', formatCoordinates(feature)],
        ['Kapasitas Pengolahan', formatCapacity(data.kapasitas_bpsd)],
        ['Produksi LPG', formatProduction(data.produksi_lpg_ton)],
        ['Tahun', textOrDefault(year)],
        ['Sumber', textOrDefault(data.sumber_data)]
    ];

    return `
        <div class="oilmap-popup">
            <h6>${escapeHTML(textOrDefault(data.nama_kilang))}</h6>
            <hr>
            ${rows.map(([label, value]) =>
                `<p><strong>${label}:</strong> ${escapeHTML(value)}</p>`
            ).join('')}
            ${warning}
        </div>`;
}

function showPopup(latlng, content) {
    L.popup({ maxWidth: 300, maxHeight: 280 })
        .setLatLng(latlng)
        .setContent(content)
        .openOn(map);
}


/* ================= 8. GET FEATURE INFO ================= */

function getFeatureInfoUrl(latlng) {
    const bounds = map.getBounds();
    const southWest = map.options.crs.project(bounds.getSouthWest());
    const northEast = map.options.crs.project(bounds.getNorthEast());
    const point = map.latLngToContainerPoint(latlng);
    const size = map.getSize();

    const params = new URLSearchParams({
        service: 'WMS',
        version: '1.1.0',
        request: 'GetFeatureInfo',
        layers: `${WORKSPACE}:refinery_${activeYear}`,
        query_layers: `${WORKSPACE}:refinery_${activeYear}`,
        styles: '',
        srs: 'EPSG:3857',
        bbox: [southWest.x, southWest.y, northEast.x, northEast.y].join(','),
        width: size.x,
        height: size.y,
        x: Math.round(point.x),
        y: Math.round(point.y),
        format: 'image/png',
        info_format: 'application/json',
        feature_count: 5
    });

    return `${FEATURE_INFO_URL}?${params}`;
}


/* ================= 9. ZOOM KLIK TITIK KILANG ================= */

// Menghitung zoom berdasarkan target lebar area sekitar 4 km.
function getRefineryTargetZoom(clickedLocation) {
    const mapWidth = map.getSize().x;

    if (!mapWidth) {
        return 8;
    }

    const latitude = clickedLocation.lat;

    const metersPerPixelAtZoomZero =
        156543.03392 * Math.cos(latitude * Math.PI / 180);

    const calculatedZoom = Math.log2(
        (metersPerPixelAtZoomZero * mapWidth) /
        REFINERY_VIEW_WIDTH_METERS
    );

    return Math.max(
        map.getMinZoom(),
        Math.min(calculatedZoom, map.getMaxZoom())
    );
}

map.on('click', async event => {
    cancelFeatureRequest();

    const controller = new AbortController();
    featureRequest = controller;

    const clickedLocation = event.latlng;

    try {
        const response = await fetch(getFeatureInfoUrl(clickedLocation), {
            signal: controller.signal
        });

        const data = await response.json().catch(() => {
            throw new Error('Proxy PHP tidak berjalan. Periksa Apache.');
        });

        if (!response.ok) {
            throw new Error(data.error ?? `Permintaan gagal (HTTP ${response.status}).`);
        }

        if (!data.features?.length) return;

        const popupContent = data.features.map(createFeatureHTML).join('<hr>');

        const targetZoom = getRefineryTargetZoom(clickedLocation);

        map.flyTo(clickedLocation, targetZoom, {
            animate: true,
            duration: 1.2,
            easeLinearity: 0.25
        });

        map.once('moveend', () => {
            showPopup(clickedLocation, popupContent);
        });

    } catch (error) {
        if (error.name === 'AbortError') return;

        console.error('OILMAP GetFeatureInfo:', error);

        showPopup(clickedLocation, `
            <div class="oilmap-popup">
                <h6>Atribut tidak dapat dimuat</h6>
                <p>${escapeHTML(error.message)}</p>
            </div>
        `);

    } finally {
        if (featureRequest === controller) {
            featureRequest = null;
        }
    }
});


/* ================= 10. DATABASE ================= */

const searchInput = document.getElementById('searchInput');
const yearFilter = document.getElementById('yearFilter');
const provinceFilter = document.getElementById('provinceFilter');
const tableBody = document.getElementById('refineryTableBody');
const tableCount = document.getElementById('tableCount');
const tablePagination = document.getElementById('tablePagination');

const ROWS_PER_PAGE = 10;

let refineryData = [];
let filteredData = [];
let currentPage = 1;


/* ================= 11. HEADER TABEL ================= */

function initializeTableHeaders() {
    const headerRow = document.querySelector('.oilmap-table thead tr');

    if (!headerRow) return;

    const headers = [...headerRow.querySelectorAll('th')];

    const statusHeader = headers.find(th =>
        th.textContent.trim().toLowerCase() === 'status'
    );

    if (statusHeader) {
        statusHeader.textContent = 'Produksi LPG (Ton/Tahun)';
    }

    if (!headerRow.querySelector('.actions-heading')) {
        const th = document.createElement('th');
        th.className = 'actions-heading';
        th.textContent = 'Aksi';
        headerRow.appendChild(th);
    }
}


/* ================= 12. MODAL EDIT ================= */

function createEditModal() {
    if (document.getElementById('editRefineryModal')) return;

    const modalHTML = `
    <div class="modal fade" id="editRefineryModal" tabindex="-1"
         aria-labelledby="editRefineryModalLabel" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered">
            <div class="modal-content" data-bs-theme="dark"
                 style="background:#17232e;color:#edf1f3;border:1px solid rgba(255,255,255,.12)">
                <div class="modal-header">
                    <div>
                        <h5 class="modal-title" id="editRefineryModalLabel">Edit Data Kilang</h5>
                        <small style="color:#a9b5be">Perbarui informasi fasilitas kilang minyak.</small>
                    </div>
                    <button type="button" class="btn-close btn-close-white"
                            data-bs-dismiss="modal"></button>
                </div>

                <form id="editRefineryForm">
                    <div class="modal-body">
                        <input type="hidden" id="editId">
                        <div class="row g-3">
                            <div class="col-md-8">
                                <label class="form-label" for="editNama">Nama Kilang</label>
                                <input type="text" class="form-control" id="editNama" required>
                            </div>
                            <div class="col-md-4">
                                <label class="form-label" for="editTahun">Tahun</label>
                                <select class="form-select" id="editTahun" required>
                                    ${DATABASE_YEARS.map(year => `<option value="${year}">${year}</option>`).join('')}
                                </select>
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editProvinsi">Provinsi</label>
                                <input type="text" class="form-control" id="editProvinsi">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editKabupaten">Kabupaten</label>
                                <input type="text" class="form-control" id="editKabupaten">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editLatitude">Latitude</label>
                                <input type="number" step="any" class="form-control" id="editLatitude">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editLongitude">Longitude</label>
                                <input type="number" step="any" class="form-control" id="editLongitude">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editKapasitas">Kapasitas (BPSD)</label>
                                <input type="number" min="0" step="1" class="form-control" id="editKapasitas">
                            </div>
                            <div class="col-md-6">
                                <label class="form-label" for="editProduksi">Produksi LPG (Ton/Tahun)</label>
                                <input type="number" min="0" step="0.01" class="form-control" id="editProduksi">
                            </div>
                            <div class="col-12">
                                <label class="form-label" for="editSumber">Sumber Data</label>
                                <textarea class="form-control" id="editSumber" rows="3"></textarea>
                            </div>
                        </div>
                        <div id="editFormMessage" class="small mt-3"></div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Batal</button>
                        <button type="submit" class="btn btn-warning" id="saveEditButton">
                            <i class="bi bi-save me-1"></i> Simpan Perubahan
                        </button>
                    </div>
                </form>
            </div>
        </div>
    </div>`;

    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function openEditModal(id) {
    const item = refineryData.find(row => Number(row.id) === Number(id));

    if (!item) {
        alert('Data tidak ditemukan.');
        return;
    }

    document.getElementById('editId').value = item.id;
    document.getElementById('editNama').value = item.nama_kilang ?? '';
    document.getElementById('editTahun').value = String(item.tahun ?? '');
    document.getElementById('editProvinsi').value = item.provinsi ?? '';
    document.getElementById('editKabupaten').value = item.kabupaten ?? '';
    document.getElementById('editLatitude').value = item.latitude ?? '';
    document.getElementById('editLongitude').value = item.longitude ?? '';
    document.getElementById('editKapasitas').value = item.kapasitas_bpsd ?? '';
    document.getElementById('editProduksi').value = item.produksi_lpg_ton ?? '';
    document.getElementById('editSumber').value = item.sumber_data ?? '';
    document.getElementById('editFormMessage').textContent = '';

    bootstrap.Modal.getOrCreateInstance(
        document.getElementById('editRefineryModal')
    ).show();
}


/* ================= 13. UPDATE DATA ================= */

document.addEventListener('submit', async event => {
    if (event.target.id !== 'editRefineryForm') return;

    event.preventDefault();

    const button = document.getElementById('saveEditButton');
    const message = document.getElementById('editFormMessage');

    const latitudeValue = document.getElementById('editLatitude').value.trim();
    const longitudeValue = document.getElementById('editLongitude').value.trim();
    const productionValue = document.getElementById('editProduksi').value.trim();

    if ((latitudeValue === '') !== (longitudeValue === '')) {
        message.textContent = 'Latitude dan longitude harus diisi bersamaan.';
        message.className = 'small mt-3 text-danger';
        return;
    }

    const payload = {
        id: Number(document.getElementById('editId').value),
        nama_kilang: document.getElementById('editNama').value.trim(),
        tahun: document.getElementById('editTahun').value,
        provinsi: document.getElementById('editProvinsi').value.trim() || null,
        kabupaten: document.getElementById('editKabupaten').value.trim() || null,
        latitude: latitudeValue === '' ? null : Number(latitudeValue),
        longitude: longitudeValue === '' ? null : Number(longitudeValue),
        kapasitas_bpsd: document.getElementById('editKapasitas').value === ''
            ? null : Number(document.getElementById('editKapasitas').value),
        produksi_lpg_ton: productionValue === ''
            ? null : Number(productionValue),
        sumber_data: document.getElementById('editSumber').value.trim() || null
    };

    if (!payload.nama_kilang) {
        message.textContent = 'Nama kilang wajib diisi.';
        message.className = 'small mt-3 text-danger';
        return;
    }

    button.disabled = true;
    button.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Menyimpan...';

    try {
        const response = await fetch(API_URL, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Gagal memperbarui data.');
        }

        bootstrap.Modal.getOrCreateInstance(
            document.getElementById('editRefineryModal')
        ).hide();

        await loadRefineryDatabase();
        refreshMapLayers();

        alert('Data berhasil diperbarui.');

    } catch (error) {
        console.error('OILMAP update error:', error);
        message.textContent = error.message;
        message.className = 'small mt-3 text-danger';

    } finally {
        button.disabled = false;
        button.innerHTML = '<i class="bi bi-save me-1"></i> Simpan Perubahan';
    }
});


/* ================= 14. HAPUS DATA ================= */

async function deleteRefinery(id) {
    const item = refineryData.find(row => Number(row.id) === Number(id));

    if (!item) {
        alert('Data tidak ditemukan.');
        return;
    }

    const confirmed = confirm(
        `Apakah kamu yakin ingin menghapus data berikut?\n\n${item.nama_kilang} (${item.tahun})\n\nData akan dihapus permanen dari database.`
    );

    if (!confirmed) return;

    try {
        const response = await fetch(API_URL, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json'
            },
            body: JSON.stringify({ id: Number(id) })
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Gagal menghapus data.');
        }

        await loadRefineryDatabase();
        refreshMapLayers();

        alert('Data berhasil dihapus dari database.');

    } catch (error) {
        console.error('OILMAP delete error:', error);
        alert(`Gagal menghapus data: ${error.message}`);
    }
}


/* ================= 15. FILTER DATABASE ================= */

function initializeYearFilter() {
    if (!yearFilter) return;

    DATABASE_YEARS.forEach(year => {
        const exists = [...yearFilter.options].some(option => option.value === year);

        if (!exists) {
            const option = document.createElement('option');
            option.value = year;
            option.textContent = year;
            yearFilter.appendChild(option);
        }
    });
}

function initializeProvinceFilter(data) {
    if (!provinceFilter) return;

    const provinces = [...new Set(
        data.map(item => item.provinsi).filter(value => !isEmpty(value))
    )].sort((a, b) => a.localeCompare(b, 'id'));

    provinceFilter.innerHTML = '<option value="">Semua provinsi</option>';

    provinces.forEach(province => {
        const option = document.createElement('option');
        option.value = province;
        option.textContent = province;
        provinceFilter.appendChild(option);
    });
}


/* ================= 16. STATISTIK ================= */

function updateStatistics(data) {
    const totalFacilities = new Set(
        data.map(item => item.nama_kilang).filter(value => !isEmpty(value))
    ).size;

    const mappedFacilities = new Set(
        data.filter(item => !isEmpty(item.latitude) && !isEmpty(item.longitude))
            .map(item => item.nama_kilang)
    ).size;

    const totalYears = new Set(data.map(item => String(item.tahun))).size;
    const statNumbers = document.querySelectorAll('.stat-number');

    if (statNumbers[0]) statNumbers[0].textContent = String(totalFacilities).padStart(2, '0');
    if (statNumbers[1]) statNumbers[1].textContent = String(totalYears).padStart(2, '0');
    if (statNumbers[2]) statNumbers[2].textContent = String(mappedFacilities).padStart(2, '0');
    if (statNumbers[3]) statNumbers[3].textContent = String(AVAILABLE_YEARS.length).padStart(2, '0');

    const mappedCount = document.getElementById('mappedCount');

    if (mappedCount) {
        mappedCount.textContent = `${mappedFacilities} Lokasi`;
    }
}


/* ================= 17. TABEL DATABASE ================= */

function formatDatabaseCapacity(value) {
    if (isEmpty(value)) return 'Tidak tersedia';

    const number = Number(value);

    return Number.isFinite(number)
        ? `${number.toLocaleString('id-ID')} BPSD`
        : 'Tidak tersedia';
}

function renderTableRows(data) {
    if (!tableBody) return;

    if (!data.length) {
        tableBody.innerHTML = `
            <tr><td colspan="8" class="text-center py-4">
                Tidak ada data yang sesuai dengan pencarian.
            </td></tr>`;
        return;
    }

    const startIndex = (currentPage - 1) * ROWS_PER_PAGE;

    tableBody.innerHTML = data.map((item, index) => `
        <tr>
            <td>${startIndex + index + 1}</td>
            <td class="fw-semibold">${escapeHTML(textOrDefault(item.nama_kilang))}</td>
            <td>${escapeHTML(textOrDefault(item.provinsi))}</td>
            <td>${escapeHTML(textOrDefault(item.kabupaten))}</td>
            <td>${escapeHTML(formatDatabaseCapacity(item.kapasitas_bpsd))}</td>
            <td>${escapeHTML(formatProduction(item.produksi_lpg_ton))}</td>
            <td>${escapeHTML(textOrDefault(item.tahun))}</td>
            <td>
                <div class="d-flex gap-1">
                    <button type="button" class="btn btn-sm btn-outline-warning"
                        data-action="edit" data-id="${Number(item.id)}"
                        title="Edit data"><i class="bi bi-pencil-square"></i></button>
                    <button type="button" class="btn btn-sm btn-outline-danger"
                        data-action="delete" data-id="${Number(item.id)}"
                        title="Hapus data"><i class="bi bi-trash"></i></button>
                </div>
            </td>
        </tr>
    `).join('');
}

tableBody?.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');

    if (!button) return;

    const id = Number(button.dataset.id);

    if (button.dataset.action === 'edit') openEditModal(id);
    if (button.dataset.action === 'delete') deleteRefinery(id);
});


/* ================= 18. PAGINATION ================= */

function renderPagination(totalRows) {
    if (!tablePagination) return;

    const totalPages = Math.ceil(totalRows / ROWS_PER_PAGE);

    if (totalPages <= 1) {
        tablePagination.innerHTML = '';
        return;
    }

    let html = `
        <ul class="pagination pagination-sm mb-0">
            <li class="page-item ${currentPage === 1 ? 'disabled' : ''}">
                <button class="page-link" data-page="${currentPage - 1}"
                    ${currentPage === 1 ? 'disabled' : ''}>&laquo;</button>
            </li>`;

    for (let page = 1; page <= totalPages; page++) {
        html += `
            <li class="page-item ${currentPage === page ? 'active' : ''}">
                <button class="page-link" data-page="${page}">${page}</button>
            </li>`;
    }

    html += `
            <li class="page-item ${currentPage === totalPages ? 'disabled' : ''}">
                <button class="page-link" data-page="${currentPage + 1}"
                    ${currentPage === totalPages ? 'disabled' : ''}>&raquo;</button>
            </li>
        </ul>`;

    tablePagination.innerHTML = html;
}

function updateTable() {
    const keyword = searchInput?.value.trim().toLowerCase() ?? '';
    const selectedYear = yearFilter?.value ?? '';
    const selectedProvince = provinceFilter?.value ?? '';

    filteredData = refineryData.filter(item => {
        const name = String(item.nama_kilang ?? '').toLowerCase();
        const province = String(item.provinsi ?? '').toLowerCase();
        const district = String(item.kabupaten ?? '').toLowerCase();

        const matchesSearch =
            !keyword ||
            name.includes(keyword) ||
            province.includes(keyword) ||
            district.includes(keyword);

        const matchesYear =
            !selectedYear || String(item.tahun) === selectedYear;

        const matchesProvince =
            !selectedProvince || item.provinsi === selectedProvince;

        return matchesSearch && matchesYear && matchesProvince;
    });

    const totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE);

    if (currentPage > totalPages) {
        currentPage = Math.max(1, totalPages);
    }

    const startIndex = (currentPage - 1) * ROWS_PER_PAGE;
    const pageData = filteredData.slice(startIndex, startIndex + ROWS_PER_PAGE);

    renderTableRows(pageData);
    renderPagination(filteredData.length);

    const showingStart = filteredData.length ? startIndex + 1 : 0;
    const showingEnd = Math.min(startIndex + ROWS_PER_PAGE, filteredData.length);

    if (tableCount) {
        tableCount.textContent =
            `Menampilkan ${showingStart}–${showingEnd} dari ${filteredData.length} data`;
    }
}


/* ================= 19. MEMUAT DATA API ================= */

async function loadRefineryDatabase() {
    if (tableBody) {
        tableBody.innerHTML = `
            <tr><td colspan="8" class="text-center py-4">
                <span class="spinner-border spinner-border-sm me-2"></span>
                Memuat database kilang...
            </td></tr>`;
    }

    try {
        const response = await fetch(API_URL, {
            method: 'GET',
            headers: { 'Accept': 'application/json' },
            cache: 'no-store'
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error(result.message || result.error || 'Format data API tidak sesuai.');
        }

        refineryData = result.data;

        initializeYearFilter();
        initializeProvinceFilter(refineryData);
        updateStatistics(refineryData);

        if (searchInput) searchInput.disabled = false;
        if (yearFilter) yearFilter.disabled = false;
        if (provinceFilter) provinceFilter.disabled = false;

        currentPage = 1;
        updateTable();

        console.info(
            'OILMAP database berhasil dimuat:',
            refineryData.length,
            'data'
        );

    } catch (error) {
        console.error('OILMAP database error:', error);

        if (tableBody) {
            tableBody.innerHTML = `
                <tr><td colspan="8" class="text-center py-4 text-warning">
                    Database gagal dimuat. Periksa API PHP dan koneksi MySQL.
                </td></tr>`;
        }

        if (tableCount) {
            tableCount.textContent = 'Data belum dapat ditampilkan.';
        }

        if (tablePagination) {
            tablePagination.innerHTML = '';
        }
    }
}


/* Event pencarian dan filter */

searchInput?.addEventListener('input', () => {
    currentPage = 1;
    updateTable();
});

yearFilter?.addEventListener('change', () => {
    currentPage = 1;
    updateTable();
});

provinceFilter?.addEventListener('change', () => {
    currentPage = 1;
    updateTable();
});

tablePagination?.addEventListener('click', event => {
    const button = event.target.closest('button[data-page]');

    if (!button || button.disabled) return;

    const selectedPage = Number(button.dataset.page);
    const totalPages = Math.ceil(filteredData.length / ROWS_PER_PAGE);

    if (selectedPage < 1 || selectedPage > totalPages) return;

    currentPage = selectedPage;
    updateTable();
});


/* ================= 20. NAVIGASI ================= */

const navbar = document.getElementById('mainNavbar');
const navbarMenu = document.getElementById('navbarMenu');
const navLinks = navbar ? [...navbar.querySelectorAll('.nav-link')] : [];

function updateActiveLink() {
    const marker = window.innerHeight * 0.4;

    const current = navLinks.filter(link =>
        document.querySelector(link.hash)?.getBoundingClientRect().top <= marker
    ).pop() ?? navLinks[0];

    navLinks.forEach(link => {
        link.classList.toggle('active', link === current);
    });
}

window.addEventListener('scroll', updateActiveLink, { passive: true });

navLinks.forEach(link => {
    link.addEventListener('click', () => {
        if (navbarMenu?.classList.contains('show')) {
            bootstrap.Collapse.getOrCreateInstance(navbarMenu).hide();
        }
    });
});


/* ================= 21. INISIALISASI ================= */

createEditModal();
initializeTableHeaders();

updateTemporalLayer(DEFAULT_YEAR);
updateActiveLink();
loadRefineryDatabase();

const mapContainer = document.getElementById('map');

if (mapContainer && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => map.invalidateSize()).observe(mapContainer);
}
