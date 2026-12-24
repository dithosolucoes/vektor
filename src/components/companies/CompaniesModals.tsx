import type React from 'react';
import { X } from 'lucide-react';
import {
  BRAND_PLAYBOOK_CATEGORY_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  VALUE_LADDER_ROLE_ORDER,
  type BrandPlaybookCategory,
  type ValueLadderRole,
} from '../../shared/types.ts';
import {
  COMPANY_COLORS,
  type BrandModalState,
  type CompanyModalState,
  type PlaybookModalState,
  type ProductModalState,
} from './companiesTypes.ts';

interface CompaniesModalsProps {
  busyAction: boolean;
  companyModal: CompanyModalState | null;
  setCompanyModal: (next: CompanyModalState | null) => void;
  handleSaveCompany: (e: React.FormEvent) => void;
  brandModal: BrandModalState | null;
  setBrandModal: (next: BrandModalState | null) => void;
  handleSaveBrand: (e: React.FormEvent) => void;
  productModal: ProductModalState | null;
  setProductModal: (next: ProductModalState | null) => void;
  handleSaveProduct: (e: React.FormEvent) => void;
  playbookModal: PlaybookModalState | null;
  setPlaybookModal: (next: PlaybookModalState | null) => void;
  handleSavePlaybook: (e: React.FormEvent) => void;
}

export function CompaniesModals({
  busyAction,
  companyModal,
  setCompanyModal,
  handleSaveCompany,
  brandModal,
  setBrandModal,
  handleSaveBrand,
  productModal,
  setProductModal,
  handleSaveProduct,
  playbookModal,
  setPlaybookModal,
  handleSavePlaybook,
}: CompaniesModalsProps) {
  return (
    <>
      {/* MODAL: COMPANY CREATE/EDIT */}
      {companyModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCompany}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {companyModal.editingId ? 'Editar Empresa' : 'Nova Empresa'}
              </h3>
              <button
                type="button"
                onClick={() => setCompanyModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome da Empresa *</label>
                <input
                  type="text"
                  required
                  value={companyModal.name}
                  onChange={(e) => setCompanyModal({ ...companyModal, name: e.target.value })}
                  placeholder="Ex: Vektor Digital Holding"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Segmento / Mercado</label>
                <input
                  type="text"
                  value={companyModal.segment}
                  onChange={(e) => setCompanyModal({ ...companyModal, segment: e.target.value })}
                  placeholder="Ex: Educação, SaaS, E-commerce"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site / Domínio Principal</label>
                <input
                  type="text"
                  value={companyModal.website}
                  onChange={(e) => setCompanyModal({ ...companyModal, website: e.target.value })}
                  placeholder="https://suaempresa.com.br"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Cor do Monograma</label>
                <div className="flex items-center gap-2">
                  {COMPANY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCompanyModal({ ...companyModal, color: c })}
                      className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                        companyModal.color === c ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompanyModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Empresa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BRAND CREATE/EDIT */}
      {brandModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBrand}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {brandModal.editingId ? 'Editar Marca' : 'Nova Marca'}
              </h3>
              <button
                type="button"
                onClick={() => setBrandModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome da Marca *</label>
                <input
                  type="text"
                  required
                  value={brandModal.name}
                  onChange={(e) => setBrandModal({ ...brandModal, name: e.target.value })}
                  placeholder="Ex: Método Core"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Posicionamento & Promessa</label>
                <textarea
                  rows={2}
                  value={brandModal.positioning}
                  onChange={(e) => setBrandModal({ ...brandModal, positioning: e.target.value })}
                  placeholder="O que esta marca resolve e para qual público?"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tom de Voz (usado pela IA)</label>
                <input
                  type="text"
                  value={brandModal.toneOfVoice}
                  onChange={(e) => setBrandModal({ ...brandModal, toneOfVoice: e.target.value })}
                  placeholder="Ex: Direto, técnico, zero promessa milagrosa"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site da Marca</label>
                <input
                  type="text"
                  value={brandModal.website}
                  onChange={(e) => setBrandModal({ ...brandModal, website: e.target.value })}
                  placeholder="https://suamarca.com.br"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBrandModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Marca
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PRODUCT CREATE/EDIT */}
      {productModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {productModal.editingId ? 'Editar Oferta / Produto' : 'Novo Produto na Escada de Valor'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nome do Produto *</label>
                  <input
                    type="text"
                    required
                    value={productModal.name}
                    onChange={(e) => setProductModal({ ...productModal, name: e.target.value })}
                    placeholder="Ex: Programa Método Core"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Papel na Escada</label>
                  <select
                    value={productModal.role}
                    onChange={(e) =>
                      setProductModal({ ...productModal, role: e.target.value as ValueLadderRole })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    {VALUE_LADDER_ROLE_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {VALUE_LADDER_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ticket Médio (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={productModal.avgTicket}
                    onChange={(e) => setProductModal({ ...productModal, avgTicket: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custo / Taxas (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={productModal.unitCost}
                    onChange={(e) => setProductModal({ ...productModal, unitCost: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Plataforma</label>
                  <input
                    type="text"
                    value={productModal.platform}
                    onChange={(e) => setProductModal({ ...productModal, platform: e.target.value })}
                    placeholder="Hotmart, Kiwify..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">URL do Checkout / Oferta</label>
                <input
                  type="text"
                  value={productModal.checkoutUrl}
                  onChange={(e) => setProductModal({ ...productModal, checkoutUrl: e.target.value })}
                  placeholder="https://pay.hotmart.com/..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição Curta</label>
                <textarea
                  rows={2}
                  value={productModal.description}
                  onChange={(e) => setProductModal({ ...productModal, description: e.target.value })}
                  placeholder="Entregáveis ou regra de exibição no funil"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PLAYBOOK CREATE/EDIT */}
      {playbookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlaybook}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {playbookModal.editingId ? 'Editar Regra Global' : 'Nova Regra / Playbook da Marca'}
              </h3>
              <button
                type="button"
                onClick={() => setPlaybookModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={playbookModal.title}
                  onChange={(e) => setPlaybookModal({ ...playbookModal, title: e.target.value })}
                  placeholder="Ex: Política de Janela 24h Meta"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Categoria</label>
                <select
                  value={playbookModal.category}
                  onChange={(e) =>
                    setPlaybookModal({
                      ...playbookModal,
                      category: e.target.value as BrandPlaybookCategory,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                >
                  {(Object.keys(BRAND_PLAYBOOK_CATEGORY_LABELS) as BrandPlaybookCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {BRAND_PLAYBOOK_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Regra / Diretriz *</label>
                <textarea
                  rows={4}
                  required
                  value={playbookModal.content}
                  onChange={(e) => setPlaybookModal({ ...playbookModal, content: e.target.value })}
                  placeholder="Descreva a diretriz que a IA e a equipe devem seguir nos funis desta marca."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlaybookModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Regra
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
