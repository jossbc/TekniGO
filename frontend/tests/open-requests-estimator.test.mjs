import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { MemoryRouter } = require('react-router-dom')

let mockSuggestedRange = null
let mockSelectedUnit = ''
let mockQuantity = '1'
let mockCounterOfferRange = null

const result = await build({
  stdin: {
    contents: `
      export { default as OpenRequestForm } from './src/components/OpenRequestForm'
      export { default as CounterOfferModal } from './src/components/CounterOfferModal'
      export { formatUnitLabel } from './src/lib/clientRequests'
    `,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.css': 'empty' },
  define: { 'import.meta.env': '{}' },
})

const module = { exports: {} }
let activeComponent = 'form'
let stateIdx = 0

new Function('require', 'module', 'exports', result.outputFiles[0].text)((id) => {
  if (id === 'react') {
    return {
      ...React,
      useEffect() {},
      useState(initial) {
        const idx = stateIdx++
        if (activeComponent === 'form') {
          // 11: suggestedRange, 12: loadingRange, 19: selectedEstimatorUnit, 20: estimatorQuantity
          if (idx === 11) return [mockSuggestedRange, () => {}]
          if (idx === 12) return [false, () => {}]
          if (idx === 19) return [mockSelectedUnit, () => {}]
          if (idx === 20) return [mockQuantity, () => {}]
        } else if (activeComponent === 'counter') {
          // 0: step, 1: montoInput, 2: justificacion, 3: error, 4: submitting, 5: suggestedRange, 6: loadingRange
          if (idx === 5) return [mockCounterOfferRange, () => {}]
          if (idx === 6) return [false, () => {}]
        }
        return [initial, () => {}]
      },
    }
  }
  return require(id)
}, module, module.exports)

const sampleSpecialties = [{ id: 'spec-elec', nombre: 'Electricidad' }]
const enabledEligibility = {
  puede_contratar: true,
  identidad_verificada: true,
  correo_verificado: true,
  telefono_verificado: true,
  motivos: [],
}

const multiUnitRange = {
  especialidad_id: 'spec-elec',
  tiene_referencia: true,
  unidad_cobro: 'POR_SERVICIO',
  tarifa_minima: 700,
  tarifa_maxima: 1100,
  tarifa_promedio: 900,
  rango_sugerido_min: 765,
  rango_sugerido_max: 1035,
  servicios_comparables: 4,
  origen_tarifa: 'SERVICIOS_ACTIVOS',
  regla_calculo: 'Tarifa promedio ± 15%.',
  mensaje: 'Rango sugerido calculado con 4 tarifas comparables en la unidad POR_SERVICIO.',
  unidades: [
    {
      unidad_cobro: 'POR_SERVICIO',
      tarifa_promedio: 900,
      tarifa_minima: 700,
      tarifa_maxima: 1100,
      rango_sugerido_min: 765,
      rango_sugerido_max: 1035,
      cantidad_servicios: 4,
      origen_tarifa: 'SERVICIOS_ACTIVOS',
    },
    {
      unidad_cobro: 'POR_HORA',
      tarifa_promedio: 300,
      tarifa_minima: 250,
      tarifa_maxima: 350,
      rango_sugerido_min: 255,
      rango_sugerido_max: 345,
      cantidad_servicios: 3,
      origen_tarifa: 'SERVICIOS_ACTIVOS',
    },
    {
      unidad_cobro: 'POR_DIA',
      tarifa_promedio: 1800,
      tarifa_minima: null,
      tarifa_maxima: null,
      rango_sugerido_min: 1530,
      rango_sugerido_max: 2070,
      cantidad_servicios: 0,
      origen_tarifa: 'CONFIGURADA',
    },
    {
      unidad_cobro: 'POR_PROYECTO',
      tarifa_promedio: 4000,
      tarifa_minima: 3500,
      tarifa_maxima: 4500,
      rango_sugerido_min: 3400,
      rango_sugerido_max: 4600,
      cantidad_servicios: 2,
      origen_tarifa: 'SERVICIOS_ACTIVOS',
    },
  ],
}

function renderOpenRequestForm() {
  activeComponent = 'form'
  stateIdx = 0
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      {},
      React.createElement(module.exports.OpenRequestForm, {
        user: { uid: 'client-1', email: 'cliente@example.com' },
        initialSpecialties: sampleSpecialties,
        initialEligibility: enabledEligibility,
      }),
    ),
  )
}

function renderCounterOfferModal() {
  activeComponent = 'counter'
  stateIdx = 0
  return renderToStaticMarkup(
    React.createElement(module.exports.CounterOfferModal, {
      isOpen: true,
      onClose: () => {},
      onSubmit: async () => {},
      solicitudId: 'req-1',
      presupuestoOriginal: 850,
      especialidadId: 'spec-elec',
      especialidadNombre: 'Electricidad',
      municipio: 'Distrito Central',
      sector: 'Col. Kennedy',
      user: { uid: 'tech-1', email: 'tecnico@example.com' },
    }),
  )
}

test('formatUnitLabel formats POR_PROYECTO properly', () => {
  assert.equal(module.exports.formatUnitLabel('POR_PROYECTO'), 'por proyecto')
})

test('OpenRequestForm displays all available billing units with ranges and origins', () => {
  mockSuggestedRange = multiUnitRange
  mockSelectedUnit = 'POR_SERVICIO'
  mockQuantity = '1'

  const html = renderOpenRequestForm()
  assert.ok(html.includes('Referencia de tarifas y estimador aproximado'))
  assert.ok(html.includes('por servicio'))
  assert.ok(html.includes('por hora'))
  assert.ok(html.includes('por día'))
  assert.ok(html.includes('por proyecto'))
  assert.ok(html.includes('4 servicios activos'))
  assert.ok(html.includes('Tarifa configurada'))
  assert.ok(html.includes('Usar aproximado'))
  assert.ok(!html.includes('Horas estimadas:'))
})

test('OpenRequestForm multiplies suggested range when POR_HORA and quantity > 1', () => {
  mockSuggestedRange = multiUnitRange
  mockSelectedUnit = 'POR_HORA'
  mockQuantity = '3'

  const html = renderOpenRequestForm()
  assert.ok(html.includes('Horas estimadas:'))
  assert.ok(html.includes('× 3 horas'))
  // 255 * 3 = 765, 345 * 3 = 1,035, 300 * 3 = 900
  assert.ok(html.includes('765.00'))
  assert.ok(html.includes('1,035.00') || html.includes('1035.00'))
  assert.ok(html.includes('900.00'))
})

test('OpenRequestForm multiplies suggested range when POR_DIA and quantity > 1', () => {
  mockSuggestedRange = multiUnitRange
  mockSelectedUnit = 'POR_DIA'
  mockQuantity = '2'

  const html = renderOpenRequestForm()
  assert.ok(html.includes('Días estimados:'))
  assert.ok(html.includes('× 2 días'))
  // 1530 * 2 = 3060, 2070 * 2 = 4140, 1800 * 2 = 3600
  assert.ok(html.includes('3,060.00') || html.includes('3060.00'))
  assert.ok(html.includes('4,140.00') || html.includes('4140.00'))
  assert.ok(html.includes('3,600.00') || html.includes('3600.00'))
})

test('CounterOfferModal renders compact market reference for the specialty', () => {
  mockCounterOfferRange = multiUnitRange

  const html = renderCounterOfferModal()
  assert.ok(html.includes('Referencia de mercado en esta especialidad'))
  assert.ok(html.includes('por servicio:'))
  assert.ok(html.includes('por hora:'))
  assert.ok(html.includes('765.00'))
  assert.ok(html.includes('255.00'))
})
