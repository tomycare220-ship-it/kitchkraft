import React, { useState, useMemo } from 'react';
import {
  Plus,
  Edit,
  Trash2,
  Copy,
  Eye,
  EyeOff,
  Upload,
  DollarSign,
  Boxes,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
  Image as ImageIcon,
  Sparkles,
  X,
  Save,
  Check,
  ChevronRight,
  Factory,
  Store,
  Building2,
  Truck,
  Settings,
  Layers,
  FileSpreadsheet,
  HelpCircle,
} from 'lucide-react';
import {
  Product,
  UserSession,
  WebsiteSettings,
  IceCreamProcessStage,
  IceCreamComparisonData,
} from '../../types';
import { api } from '../../utils/api';
import { initialProcessStages, initialComparisonData } from '../../data/initialIceCreamData';
import { resolveIceCreamImage, ICE_CREAM_EQUIPMENT_IMAGES } from '../../utils/iceCreamImages';

interface IceCreamMachineryAdminProps {
  products: Product[];
  currentUser: UserSession;
  settings: WebsiteSettings;
  onRefreshProducts: () => Promise<void>;
  onNavigateWebsite: (view?: string) => void;
  onViewProductDetails?: (product: Product) => void;
}

const PLANT_TYPES = [
  { id: 'all', label: 'All Plants' },
  { id: 'small', label: 'Small Plant' },
  { id: 'medium', label: 'Medium Plant' },
  { id: 'vending', label: 'Vending & Mobile' },
  { id: 'both', label: 'Universal / Both' },
];

const PLANT_SECTIONS = [
  { id: 'all', label: 'All Sections' },
  { id: 'mix_prep', label: 'Mix Prep & Processing' },
  { id: 'freezing', label: 'Freezing Equipment' },
  { id: 'filling', label: 'Filling & Forming' },
  { id: 'hardening', label: 'Hardening & Cold Storage' },
  { id: 'utilities', label: 'Utilities & Plant Accessories' },
  { id: 'vending', label: 'Vending & Mobile Freezers' },
];

export const IceCreamMachineryAdmin: React.FC<IceCreamMachineryAdminProps> = ({
  products,
  currentUser,
  settings,
  onRefreshProducts,
  onNavigateWebsite,
  onViewProductDetails,
}) => {
  const [activeTab, setActiveTab] = useState<'machinery' | 'process_flow' | 'comparison'>('machinery');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlantType, setSelectedPlantType] = useState('all');
  const [selectedPlantSection, setSelectedPlantSection] = useState('all');
  const [selectedVisibility, setSelectedVisibility] = useState('All');
  const [actionSuccessMsg, setActionSuccessMsg] = useState('');
  const [actionErrorMsg, setActionErrorMsg] = useState('');
  const [loadingAction, setLoadingAction] = useState(false);

  // Machine Edit/Add Modal
  const [machineModalOpen, setMachineModalOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Partial<Product> | null>(null);

  // Quick Action Modals
  const [priceModalMachine, setPriceModalMachine] = useState<Product | null>(null);
  const [quickPrice, setQuickPrice] = useState<number>(0);
  const [quickDiscountPrice, setQuickDiscountPrice] = useState<number>(0);
  const [quickPurchaseMode, setQuickPurchaseMode] = useState<'add_to_cart' | 'price_on_request' | 'request_quote'>('add_to_cart');

  const [stockModalMachine, setStockModalMachine] = useState<Product | null>(null);
  const [quickStock, setQuickStock] = useState<number>(0);

  const [imageModalMachine, setImageModalMachine] = useState<Product | null>(null);
  const [quickImageUrl, setQuickImageUrl] = useState<string>('');

  const [specsModalMachine, setSpecsModalMachine] = useState<Product | null>(null);
  const [quickSpecs, setQuickSpecs] = useState<Array<{ key: string; value: string }>>([]);

  const [previewMachine, setPreviewMachine] = useState<Product | null>(null);
  const [deleteConfirmMachine, setDeleteConfirmMachine] = useState<Product | null>(null);

  // Process Flow CMS State
  const [processStages, setProcessStages] = useState<IceCreamProcessStage[]>(initialProcessStages);
  const [savingProcessFlow, setSavingProcessFlow] = useState(false);

  // Comparison Matrix CMS State
  const [comparisonData, setComparisonData] = useState<IceCreamComparisonData>(initialComparisonData);
  const [savingComparison, setSavingComparison] = useState(false);

  // Load CMS on mount
  React.useEffect(() => {
    async function loadCMS() {
      try {
        const [stages, comp] = await Promise.all([
          api.getIceCreamProcessFlow(),
          api.getIceCreamComparison(),
        ]);
        if (stages && stages.length) setProcessStages(stages);
        if (comp && comp.rows && comp.rows.length) setComparisonData(comp);
      } catch (e) {
        console.warn('Failed to load ice cream CMS in admin:', e);
      }
    }
    loadCMS();
  }, []);

  // Filter machines for Ice Cream Machine category
  const iceCreamMachines = useMemo(() => {
    return products.filter((p) => p.categoryId === 'ice-cream-machine');
  }, [products]);

  const filteredMachines = useMemo(() => {
    return iceCreamMachines.filter((machine) => {
      const matchSearch =
        searchQuery === '' ||
        machine.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        machine.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        machine.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchPlant =
        selectedPlantType === 'all' ||
        machine.plantType === selectedPlantType ||
        (selectedPlantType === 'small' && machine.plantType === 'both') ||
        (selectedPlantType === 'medium' && machine.plantType === 'both');

      const matchSection =
        selectedPlantSection === 'all' || machine.plantSection === selectedPlantSection;

      const matchVisibility =
        selectedVisibility === 'All' ||
        (selectedVisibility === 'Published' && machine.visibility !== 'Draft') ||
        (selectedVisibility === 'Draft' && machine.visibility === 'Draft');

      return matchSearch && matchPlant && matchSection && matchVisibility;
    });
  }, [iceCreamMachines, searchQuery, selectedPlantType, selectedPlantSection, selectedVisibility]);

  // Statistics
  const stats = useMemo(() => {
    const total = iceCreamMachines.length;
    const smallCount = iceCreamMachines.filter((p) => p.plantType === 'small' || p.plantType === 'both').length;
    const mediumCount = iceCreamMachines.filter((p) => p.plantType === 'medium' || p.plantType === 'both').length;
    const vendingCount = iceCreamMachines.filter((p) => p.plantType === 'vending').length;
    const priceOnRequestCount = iceCreamMachines.filter(
      (p) => p.purchaseMode === 'price_on_request' || p.purchaseMode === 'request_quote' || !p.price
    ).length;
    return { total, smallCount, mediumCount, vendingCount, priceOnRequestCount };
  }, [iceCreamMachines]);

  const showNotification = (msg: string, isError = false) => {
    if (isError) {
      setActionErrorMsg(msg);
      setTimeout(() => setActionErrorMsg(''), 4000);
    } else {
      setActionSuccessMsg(msg);
      setTimeout(() => setActionSuccessMsg(''), 4000);
    }
  };

  // --- Handlers for 9 Required Admin Actions ---

  // 1. Add New Machine
  const handleOpenAdd = () => {
    setEditingMachine({
      name: '',
      sku: `KK-IC-${Date.now().toString().slice(-4)}`,
      modelNumber: 'KK-IC-MOD',
      categoryId: 'ice-cream-machine',
      categoryName: 'Ice Cream Machine',
      subcategory: 'Mix Preparation & Processing',
      plantType: 'small',
      plantSection: 'mix_prep',
      classification: 'essential',
      hsnCode: '84388090',
      price: 150000,
      discountPrice: 140000,
      gstRate: 18,
      purchaseMode: 'add_to_cart',
      availability: 'In Stock',
      visibility: 'Published',
      materialGrade: 'Food-Grade AISI 304 Stainless Steel',
      capacity: '200 Litres Batch Capacity',
      supportedCapacities: [],
      motorPower: '2 HP Sanitary Motor',
      powerSupply: '415V AC, 3 Phase, 50 Hz',
      weight: '150 kg',
      dimensions: '40" x 36" x 55"',
      warranty: '12 Months comprehensive manufacturer warranty',
      warrantyMonths: 12,
      stockQuantity: 5,
      lowStockThreshold: 1,
      unit: 'Unit',
      featured: false,
      newArrival: true,
      description: 'High-grade commercial ice cream equipment engineered with sanitary SS 304 food contact surfaces.',
      specifications: {
        'Tank Volume': '200 Litres',
        'Material of Construction': 'Food-Grade SS 304',
        'Motor Specification': '2 HP TEFC Flange Mounted Motor',
        'Discharge Valve': '1.5-Inch Triclamp Sanitary Butterfly Valve',
      },
      images: [ICE_CREAM_EQUIPMENT_IMAGES.mixPasteurizer],
    });
    setMachineModalOpen(true);
  };

  // 2. Edit Machine
  const handleOpenEdit = (machine: Product) => {
    setEditingMachine({ ...machine });
    setMachineModalOpen(true);
  };

  // 3. Save Machine (Add or Update)
  const handleSaveMachine = async () => {
    if (!editingMachine || !editingMachine.name?.trim()) {
      showNotification('Machine name is required.', true);
      return;
    }

    setLoadingAction(true);
    try {
      const isNew = !editingMachine.id;
      if (isNew) {
        await api.addProduct({
          ...editingMachine,
          categoryId: 'ice-cream-machine',
          categoryName: 'Ice Cream Machine',
        });
        showNotification(`Machine "${editingMachine.name}" added to catalog.`);
      } else {
        await api.updateProduct(editingMachine.id!, editingMachine);
        showNotification(`Machine "${editingMachine.name}" updated successfully.`);
      }
      setMachineModalOpen(false);
      setEditingMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to save machine.', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 4. Quick Price Update
  const handleOpenPriceModal = (machine: Product) => {
    setPriceModalMachine(machine);
    setQuickPrice(machine.price || 0);
    setQuickDiscountPrice(machine.discountPrice || 0);
    setQuickPurchaseMode(machine.purchaseMode || 'add_to_cart');
  };

  const handleSaveQuickPrice = async () => {
    if (!priceModalMachine) return;
    setLoadingAction(true);
    try {
      await api.updateProduct(priceModalMachine.id, {
        price: Number(quickPrice),
        discountPrice: Number(quickDiscountPrice),
        purchaseMode: quickPurchaseMode,
      });
      showNotification(`Price updated for ${priceModalMachine.name}`);
      setPriceModalMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to update price', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 5. Quick Image Replace / Upload
  const handleOpenImageModal = (machine: Product) => {
    setImageModalMachine(machine);
    setQuickImageUrl(machine.images?.[0] || '');
  };

  const handleSaveQuickImage = async () => {
    if (!imageModalMachine) return;
    if (!quickImageUrl.trim()) {
      showNotification('Please enter a valid image URL', true);
      return;
    }
    setLoadingAction(true);
    try {
      await api.updateProduct(imageModalMachine.id, {
        images: [quickImageUrl.trim(), ...(imageModalMachine.images?.slice(1) || [])],
      });
      showNotification(`Image updated for ${imageModalMachine.name}`);
      setImageModalMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to update image', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 6. Quick Stock Update
  const handleOpenStockModal = (machine: Product) => {
    setStockModalMachine(machine);
    setQuickStock(machine.stockQuantity ?? 5);
  };

  const handleSaveQuickStock = async () => {
    if (!stockModalMachine) return;
    setLoadingAction(true);
    try {
      await api.updateProduct(stockModalMachine.id, {
        stockQuantity: Number(quickStock),
        availability: Number(quickStock) > 0 ? 'In Stock' : 'Out of Stock',
      });
      showNotification(`Stock updated for ${stockModalMachine.name}`);
      setStockModalMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to update stock', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 7. Manage Specifications Modal
  const handleOpenSpecsModal = (machine: Product) => {
    setSpecsModalMachine(machine);
    const entries = Object.entries(machine.specifications || {}).map(([key, value]) => ({
      key,
      value: String(value),
    }));
    setQuickSpecs(entries.length ? entries : [{ key: '', value: '' }]);
  };

  const handleSaveQuickSpecs = async () => {
    if (!specsModalMachine) return;
    setLoadingAction(true);
    try {
      const specMap: Record<string, string> = {};
      quickSpecs.forEach(({ key, value }) => {
        if (key.trim()) {
          specMap[key.trim()] = value.trim();
        }
      });
      await api.updateProduct(specsModalMachine.id, {
        specifications: specMap,
      });
      showNotification(`Specifications updated for ${specsModalMachine.name}`);
      setSpecsModalMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to update specs', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 8. Publish / Unpublish Toggle
  const handleToggleVisibility = async (machine: Product) => {
    const newVis = machine.visibility === 'Draft' ? 'Published' : 'Draft';
    setLoadingAction(true);
    try {
      await api.updateProduct(machine.id, { visibility: newVis });
      showNotification(`Set ${machine.name} to ${newVis}.`);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to toggle visibility', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // 9. Delete / Archive
  const handleDeleteMachine = async () => {
    if (!deleteConfirmMachine) return;
    setLoadingAction(true);
    try {
      await api.deleteProduct(deleteConfirmMachine.id);
      showNotification(`Archived ${deleteConfirmMachine.name} from catalog.`);
      setDeleteConfirmMachine(null);
      await onRefreshProducts();
    } catch (err: any) {
      showNotification(err.message || 'Failed to delete machine', true);
    } finally {
      setLoadingAction(false);
    }
  };

  // Process Flow CMS Save
  const handleSaveProcessFlow = async () => {
    setSavingProcessFlow(true);
    try {
      await api.updateIceCreamProcessFlow(processStages, currentUser.name);
      showNotification('Updated 13-stage ice cream process flow CMS successfully.');
    } catch (err: any) {
      showNotification(err.message || 'Failed to save process flow', true);
    } finally {
      setSavingProcessFlow(false);
    }
  };

  // Comparison Matrix CMS Save
  const handleSaveComparison = async () => {
    setSavingComparison(true);
    try {
      await api.updateIceCreamComparison(comparisonData, currentUser.name);
      showNotification('Updated Small vs Medium plant comparison matrix CMS.');
    } catch (err: any) {
      showNotification(err.message || 'Failed to save comparison table', true);
    } finally {
      setSavingComparison(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb Path as requested */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span>Admin Login</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span>Product Management</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="font-bold text-blue-700">Ice Cream Machinery</span>
      </div>

      {/* Top Banner & Header */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-[11px] font-bold uppercase tracking-wider mb-2 border border-blue-400/30">
            <Factory className="w-3.5 h-3.5 text-blue-400" />
            <span>Industrial Dairy & Food Processing Line</span>
          </div>
          <h1 className="text-2xl font-black tracking-tight text-white">
            Ice Cream Machinery & Complete Plant CMS
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl mt-1">
            Manage small-scale and medium-scale plant machinery, continuous freezers, automated filling lines, vending carts, 13-stage process flow, and comparison matrix.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onNavigateWebsite('ice-cream-machine')}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View Public Page</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow-lg transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>+ Add New Machine</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {actionSuccessMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2 animate-fade-in font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}
      {actionErrorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-xl text-xs flex items-center gap-2 animate-fade-in font-medium">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{actionErrorMsg}</span>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
            Total Machines
          </span>
          <span className="text-2xl font-black text-slate-900">{stats.total}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block">
            Small Plant Lines
          </span>
          <span className="text-2xl font-black text-blue-700">{stats.smallCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider block">
            Medium Plant Lines
          </span>
          <span className="text-2xl font-black text-indigo-700">{stats.mediumCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <span className="text-[10px] font-bold text-pink-600 uppercase tracking-wider block">
            Vending & Mobile
          </span>
          <span className="text-2xl font-black text-pink-700">{stats.vendingCount}</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs col-span-2 sm:col-span-1">
          <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider block">
            Price on Request
          </span>
          <span className="text-2xl font-black text-amber-700">{stats.priceOnRequestCount}</span>
        </div>
      </div>

      {/* Tabs Selector: Machinery Products vs Process Flow CMS vs Comparison Table */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-xs font-bold">
        <button
          onClick={() => setActiveTab('machinery')}
          className={`py-2.5 px-4 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'machinery'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Ice Cream Machinery ({iceCreamMachines.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('process_flow')}
          className={`py-2.5 px-4 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'process_flow'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>13-Stage Process Flow CMS</span>
        </button>

        <button
          onClick={() => setActiveTab('comparison')}
          className={`py-2.5 px-4 border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
            activeTab === 'comparison'
              ? 'border-blue-600 text-blue-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Plant Comparison Matrix CMS</span>
        </button>
      </div>

      {/* TAB 1: MACHINERY CATALOG TABLE */}
      {activeTab === 'machinery' && (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              {/* Plant Filter */}
              <select
                value={selectedPlantType}
                onChange={(e) => setSelectedPlantType(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                {PLANT_TYPES.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.label}
                  </option>
                ))}
              </select>

              {/* Plant Section Filter */}
              <select
                value={selectedPlantSection}
                onChange={(e) => setSelectedPlantSection(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                {PLANT_SECTIONS.map((sec) => (
                  <option key={sec.id} value={sec.id}>
                    {sec.label}
                  </option>
                ))}
              </select>

              {/* Visibility Filter */}
              <select
                value={selectedVisibility}
                onChange={(e) => setSelectedVisibility(e.target.value)}
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-medium text-slate-700"
              >
                <option value="All">All Statuses</option>
                <option value="Published">Published</option>
                <option value="Draft">Draft / Unpublished</option>
              </select>
            </div>

            {/* Search Box */}
            <div className="relative w-full md:w-72">
              <input
                type="text"
                placeholder="Search by name, SKU, capacity..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-xs"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <th className="py-3 px-3">Machine</th>
                    <th className="py-3 px-3">Plant Type</th>
                    <th className="py-3 px-3">Section</th>
                    <th className="py-3 px-3">Ex-Works Price</th>
                    <th className="py-3 px-3">Stock</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMachines.map((machine) => {
                    const isPoR =
                      machine.purchaseMode === 'price_on_request' ||
                      machine.purchaseMode === 'request_quote' ||
                      !machine.price;
                    return (
                      <tr key={machine.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Machine Details */}
                        <td className="py-3 px-3 max-w-xs">
                          <div className="flex items-center gap-3">
                            <img
                              src={resolveIceCreamImage(machine)}
                              alt={machine.name}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 block truncate">
                                {machine.name}
                              </span>
                              <span className="text-[11px] text-slate-400 font-mono block">
                                {machine.sku}
                              </span>
                              {machine.capacity && (
                                <span className="text-[10px] text-blue-600 font-semibold block truncate">
                                  {machine.capacity}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Plant Type */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                              machine.plantType === 'small'
                                ? 'bg-blue-100 text-blue-800'
                                : machine.plantType === 'medium'
                                ? 'bg-indigo-100 text-indigo-800'
                                : machine.plantType === 'vending'
                                ? 'bg-pink-100 text-pink-800'
                                : 'bg-slate-100 text-slate-800'
                            }`}
                          >
                            {machine.plantType || 'small'}
                          </span>
                        </td>

                        {/* Section */}
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600 text-[11px]">
                          {machine.plantSection === 'mix_prep'
                            ? 'Mix Prep'
                            : machine.plantSection === 'freezing'
                            ? 'Freezing'
                            : machine.plantSection === 'filling'
                            ? 'Filling & Packaging'
                            : machine.plantSection === 'hardening'
                            ? 'Hardening & Storage'
                            : machine.plantSection === 'utilities'
                            ? 'Plant Utilities'
                            : machine.plantSection === 'vending'
                            ? 'Vending & Mobile'
                            : machine.subcategory || 'Standard'}
                        </td>

                        {/* Price */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isPoR ? (
                            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                              Price on Request
                            </span>
                          ) : (
                            <span className="font-black text-slate-900">
                              ₹{machine.price.toLocaleString('en-IN')}
                            </span>
                          )}
                        </td>

                        {/* Stock */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              (machine.stockQuantity ?? 5) > 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {machine.stockQuantity ?? 5} in stock
                          </span>
                        </td>

                        {/* Visibility */}
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              machine.visibility !== 'Draft'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {machine.visibility !== 'Draft' ? 'Published' : 'Draft'}
                          </span>
                        </td>

                        {/* Action Buttons */}
                        <td className="py-3 px-3 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-1">
                            {/* Preview */}
                            <button
                              onClick={() => setPreviewMachine(machine)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md"
                              title="Preview Product"
                              aria-label={`Preview ${machine.name}`}
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {/* Quick Price */}
                            <button
                              onClick={() => handleOpenPriceModal(machine)}
                              className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded-md"
                              title="Update Price"
                              aria-label={`Update Price for ${machine.name}`}
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                            </button>

                            {/* Quick Stock */}
                            <button
                              onClick={() => handleOpenStockModal(machine)}
                              className="p-1.5 text-slate-500 hover:text-indigo-700 hover:bg-slate-100 rounded-md"
                              title="Manage Stock"
                              aria-label={`Manage Stock for ${machine.name}`}
                            >
                              <Boxes className="w-3.5 h-3.5" />
                            </button>

                            {/* Quick Specs */}
                            <button
                              onClick={() => handleOpenSpecsModal(machine)}
                              className="p-1.5 text-slate-500 hover:text-purple-700 hover:bg-slate-100 rounded-md"
                              title="Manage Specifications"
                              aria-label={`Manage Specifications for ${machine.name}`}
                            >
                              <Settings className="w-3.5 h-3.5" />
                            </button>

                            {/* Quick Image */}
                            <button
                              onClick={() => handleOpenImageModal(machine)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md"
                              title="Upload / Replace Image"
                              aria-label={`Replace Image for ${machine.name}`}
                            >
                              <ImageIcon className="w-3.5 h-3.5" />
                            </button>

                            {/* Publish / Unpublish Toggle */}
                            <button
                              onClick={() => handleToggleVisibility(machine)}
                              className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-slate-100 rounded-md"
                              title={machine.visibility === 'Draft' ? 'Publish' : 'Unpublish'}
                              aria-label={`${machine.visibility === 'Draft' ? 'Publish' : 'Unpublish'} ${machine.name}`}
                            >
                              {machine.visibility === 'Draft' ? (
                                <Eye className="w-3.5 h-3.5 text-amber-600" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                              )}
                            </button>

                            {/* Edit */}
                            <button
                              onClick={() => handleOpenEdit(machine)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-slate-100 rounded-md"
                              title="Edit Product"
                              aria-label={`Edit ${machine.name}`}
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>

                            {/* Delete */}
                            <button
                              onClick={() => setDeleteConfirmMachine(machine)}
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-slate-100 rounded-md"
                              title="Delete / Archive"
                              aria-label={`Archive ${machine.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROCESS FLOW CMS EDITOR */}
      {activeTab === 'process_flow' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                13-Stage Ice Cream Production Process Flow
              </h3>
              <p className="text-xs text-slate-500">
                Edit the stages displayed on the public Ice Cream Plant Machinery page.
              </p>
            </div>
            <button
              onClick={handleSaveProcessFlow}
              disabled={savingProcessFlow}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingProcessFlow ? 'Saving Flow...' : 'Save Process Flow CMS'}</span>
            </button>
          </div>

          <div className="space-y-4">
            {processStages.map((stage, idx) => (
              <div
                key={stage.id}
                className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-lg bg-blue-600 text-white font-black text-xs flex items-center justify-center">
                    {stage.stageNumber}
                  </span>
                  <input
                    type="text"
                    value={stage.title}
                    onChange={(e) => {
                      const updated = [...processStages];
                      updated[idx].title = e.target.value;
                      setProcessStages(updated);
                    }}
                    className="flex-1 px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-md bg-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Process Description
                  </label>
                  <textarea
                    rows={2}
                    value={stage.description}
                    onChange={(e) => {
                      const updated = [...processStages];
                      updated[idx].description = e.target.value;
                      setProcessStages(updated);
                    }}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="block text-[10px] text-slate-500">Operating Temperature</label>
                    <input
                      type="text"
                      value={stage.temperature || ''}
                      onChange={(e) => {
                        const updated = [...processStages];
                        updated[idx].temperature = e.target.value;
                        setProcessStages(updated);
                      }}
                      placeholder="e.g. 80°C - 85°C"
                      className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">System Pressure</label>
                    <input
                      type="text"
                      value={stage.pressure || ''}
                      onChange={(e) => {
                        const updated = [...processStages];
                        updated[idx].pressure = e.target.value;
                        setProcessStages(updated);
                      }}
                      placeholder="e.g. 150 - 200 Bar"
                      className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Duration / Holding</label>
                    <input
                      type="text"
                      value={stage.duration || ''}
                      onChange={(e) => {
                        const updated = [...processStages];
                        updated[idx].duration = e.target.value;
                        setProcessStages(updated);
                      }}
                      placeholder="e.g. 15-20 Seconds"
                      className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500">Recommended Equipment</label>
                    <input
                      type="text"
                      value={stage.equipmentUsed || ''}
                      onChange={(e) => {
                        const updated = [...processStages];
                        updated[idx].equipmentUsed = e.target.value;
                        setProcessStages(updated);
                      }}
                      placeholder="e.g. Plate Pasteurizer"
                      className="w-full px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COMPARISON TABLE CMS EDITOR */}
      {activeTab === 'comparison' && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-slate-200">
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                Small vs Medium Plant Comparison Table CMS
              </h3>
              <p className="text-xs text-slate-500">
                Update the 8 feature comparisons and technical note.
              </p>
            </div>
            <button
              onClick={handleSaveComparison}
              disabled={savingComparison}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingComparison ? 'Saving Matrix...' : 'Save Comparison CMS'}</span>
            </button>
          </div>

          <div className="space-y-4">
            {comparisonData.rows.map((row, idx) => (
              <div
                key={row.id || idx}
                className="p-4 bg-slate-50 rounded-xl border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-3 text-xs"
              >
                <div>
                  <label className="block font-bold text-slate-600 text-[11px] mb-1">
                    Feature Name
                  </label>
                  <input
                    type="text"
                    value={row.feature}
                    onChange={(e) => {
                      const updated = { ...comparisonData };
                      updated.rows[idx].feature = e.target.value;
                      setComparisonData(updated);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-blue-700 text-[11px] mb-1">
                    Small Plant Specification
                  </label>
                  <textarea
                    rows={2}
                    value={row.smallPlant}
                    onChange={(e) => {
                      const updated = { ...comparisonData };
                      updated.rows[idx].smallPlant = e.target.value;
                      setComparisonData(updated);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-indigo-700 text-[11px] mb-1">
                    Medium Plant Specification
                  </label>
                  <textarea
                    rows={2}
                    value={row.mediumPlant}
                    onChange={(e) => {
                      const updated = { ...comparisonData };
                      updated.rows[idx].mediumPlant = e.target.value;
                      setComparisonData(updated);
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-xs"
                  />
                </div>
              </div>
            ))}

            <div>
              <label className="block font-bold text-slate-700 text-xs mb-1">
                Engineering Disclaimer / Note
              </label>
              <textarea
                rows={2}
                value={comparisonData.note}
                onChange={(e) => {
                  setComparisonData({ ...comparisonData, note: e.target.value });
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white text-xs"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT MACHINE MODAL */}
      {machineModalOpen && editingMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 overflow-hidden my-8 animate-fade-in flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
              <h3 className="font-bold text-base">
                {editingMachine.id ? 'Edit Ice Cream Machine' : 'Add New Ice Cream Machine'}
              </h3>
              <button
                onClick={() => setMachineModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Machine Name *</label>
                  <input
                    type="text"
                    value={editingMachine.name || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="e.g. Continuous Ice Cream Freezer"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">SKU Code *</label>
                  <input
                    type="text"
                    value={editingMachine.sku || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, sku: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plant Type *</label>
                  <select
                    value={editingMachine.plantType || 'small'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, plantType: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="small">Small Plant Setup</option>
                    <option value="medium">Medium Plant Setup</option>
                    <option value="vending">Vending & Mobile Freezers</option>
                    <option value="both">Both / Universal Utility</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plant Section *</label>
                  <select
                    value={editingMachine.plantSection || 'mix_prep'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, plantSection: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="mix_prep">Mix Preparation & Processing</option>
                    <option value="freezing">Freezing</option>
                    <option value="filling">Filling & Forming</option>
                    <option value="hardening">Hardening & Cold Storage</option>
                    <option value="utilities">Supporting Utilities</option>
                    <option value="vending">Vending & Mobile Freezers</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Classification *</label>
                  <select
                    value={editingMachine.classification || 'essential'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, classification: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="essential">Essential Core Machine</option>
                    <option value="optional">Optional Automation Upgrade</option>
                    <option value="utility">Utility Equipment</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Purchase Mode</label>
                  <select
                    value={editingMachine.purchaseMode || 'add_to_cart'}
                    onChange={(e) => setEditingMachine({ ...editingMachine, purchaseMode: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="add_to_cart">Add to Cart (Standard Pricing)</option>
                    <option value="price_on_request">Price on Request (Custom)</option>
                    <option value="request_quote">Request Quote</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Price (₹ INR)</label>
                  <input
                    type="number"
                    value={editingMachine.price || 0}
                    onChange={(e) => setEditingMachine({ ...editingMachine, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Discount Price (₹ INR)</label>
                  <input
                    type="number"
                    value={editingMachine.discountPrice || 0}
                    onChange={(e) => setEditingMachine({ ...editingMachine, discountPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Capacity</label>
                  <input
                    type="text"
                    value={editingMachine.capacity || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, capacity: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="e.g. 300 LPH"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Motor / Drive</label>
                  <input
                    type="text"
                    value={editingMachine.motorPower || ''}
                    onChange={(e) => setEditingMachine({ ...editingMachine, motorPower: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    placeholder="e.g. 5 HP Electric Motor"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Stock Quantity</label>
                  <input
                    type="number"
                    value={editingMachine.stockQuantity ?? 5}
                    onChange={(e) => setEditingMachine({ ...editingMachine, stockQuantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Image URL</label>
                <input
                  type="text"
                  value={editingMachine.images?.[0] || ''}
                  onChange={(e) => setEditingMachine({ ...editingMachine, images: [e.target.value] })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  placeholder="https://..."
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingMachine.description || ''}
                  onChange={(e) => setEditingMachine({ ...editingMachine, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-3 shrink-0">
              <button
                onClick={() => setMachineModalOpen(false)}
                className="px-4 py-2 text-slate-600 hover:text-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveMachine}
                disabled={loadingAction}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {loadingAction ? 'Saving...' : 'Save Machine'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: QUICK PRICE UPDATE */}
      {priceModalMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 text-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">Update Price & Mode</h3>
              <button onClick={() => setPriceModalMachine(null)}>✕</button>
            </div>
            <p className="font-semibold text-slate-700">{priceModalMachine.name}</p>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Purchase Mode</label>
              <select
                value={quickPurchaseMode}
                onChange={(e) => setQuickPurchaseMode(e.target.value as any)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="add_to_cart">Add to Cart (Priced)</option>
                <option value="price_on_request">Price on Request</option>
                <option value="request_quote">Request Quote</option>
              </select>
            </div>

            {quickPurchaseMode === 'add_to_cart' && (
              <>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ex-Works Price (₹ INR)</label>
                  <input
                    type="number"
                    value={quickPrice}
                    onChange={(e) => setQuickPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">List / MRP Price (₹ INR)</label>
                  <input
                    type="number"
                    value={quickDiscountPrice}
                    onChange={(e) => setQuickDiscountPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={() => setPriceModalMachine(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuickPrice}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded-lg"
              >
                Save Price
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: QUICK IMAGE REPLACE */}
      {imageModalMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl p-6 text-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">Upload / Replace Image</h3>
              <button onClick={() => setImageModalMachine(null)}>✕</button>
            </div>
            <p className="font-semibold text-slate-700">{imageModalMachine.name}</p>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Image URL</label>
              <input
                type="text"
                value={quickImageUrl}
                onChange={(e) => setQuickImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            {quickImageUrl && (
              <div className="aspect-video bg-slate-100 rounded-lg overflow-hidden border border-slate-200">
                <img
                  src={quickImageUrl}
                  alt="Preview"
                  className="w-full h-full object-cover"
                  onError={() => showNotification('Invalid image URL format', true)}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={() => setImageModalMachine(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuickImage}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded-lg"
              >
                Save Image
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: QUICK STOCK UPDATE */}
      {stockModalMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl p-6 text-xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-bold text-sm text-slate-900">Manage Stock</h3>
              <button onClick={() => setStockModalMachine(null)}>✕</button>
            </div>
            <p className="font-semibold text-slate-700">{stockModalMachine.name}</p>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Available Units</label>
              <input
                type="number"
                value={quickStock}
                onChange={(e) => setQuickStock(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={() => setStockModalMachine(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuickStock}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded-lg"
              >
                Save Stock
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: MANAGE SPECIFICATIONS */}
      {specsModalMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl p-6 text-xs space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 shrink-0">
              <h3 className="font-bold text-sm text-slate-900">Manage Specifications</h3>
              <button onClick={() => setSpecsModalMachine(null)}>✕</button>
            </div>
            <p className="font-semibold text-slate-700">{specsModalMachine.name}</p>

            <div className="overflow-y-auto flex-1 space-y-2 pr-1">
              {quickSpecs.map((spec, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={spec.key}
                    placeholder="Parameter (e.g. Tank Volume)"
                    onChange={(e) => {
                      const updated = [...quickSpecs];
                      updated[idx].key = e.target.value;
                      setQuickSpecs(updated);
                    }}
                    className="w-1/2 px-2.5 py-1.5 border border-slate-300 rounded-md font-semibold"
                  />
                  <input
                    type="text"
                    value={spec.value}
                    placeholder="Specification Value"
                    onChange={(e) => {
                      const updated = [...quickSpecs];
                      updated[idx].value = e.target.value;
                      setQuickSpecs(updated);
                    }}
                    className="w-1/2 px-2.5 py-1.5 border border-slate-300 rounded-md"
                  />
                  <button
                    onClick={() => setQuickSpecs(quickSpecs.filter((_, i) => i !== idx))}
                    className="p-1 text-red-500 hover:text-red-700"
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setQuickSpecs([...quickSpecs, { key: '', value: '' }])}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 pt-1"
              >
                + Add Another Specification Row
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 shrink-0">
              <button
                onClick={() => setSpecsModalMachine(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveQuickSpecs}
                className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded-lg"
              >
                Save Specifications
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: PREVIEW PRODUCT */}
      {previewMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl p-6 text-xs space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="font-mono text-slate-400 font-bold">{previewMachine.sku}</span>
              <button onClick={() => setPreviewMachine(null)}>✕</button>
            </div>

            <div className="aspect-video bg-slate-100 rounded-xl overflow-hidden border border-slate-200">
              <img
                src={resolveIceCreamImage(previewMachine)}
                alt={previewMachine.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <h3 className="font-black text-lg text-slate-900">{previewMachine.name}</h3>
            <p className="text-slate-600 leading-relaxed">{previewMachine.description}</p>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">
                Technical Specifications
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {Object.entries(previewMachine.specifications || {}).map(([k, v]) => (
                  <div key={k}>
                    <span className="font-semibold text-slate-500 block text-[10px]">{k}</span>
                    <span className="font-bold text-slate-800">{String(v)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200">
              <div>
                <span className="text-[10px] text-slate-400 block">Ex-Works Price</span>
                <span className="text-lg font-black text-slate-900">
                  {previewMachine.purchaseMode === 'price_on_request'
                    ? 'Price on Request'
                    : `₹${previewMachine.price?.toLocaleString('en-IN')}`}
                </span>
              </div>
              <button
                onClick={() => setPreviewMachine(null)}
                className="px-4 py-2 bg-slate-900 text-white font-bold rounded-lg"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: DELETE CONFIRMATION */}
      {deleteConfirmMachine && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full shadow-2xl p-6 text-xs space-y-4">
            <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h3 className="font-bold text-base text-slate-900">Archive Machine?</h3>
              <p className="text-slate-500 mt-1">
                Are you sure you want to remove <span className="font-bold text-slate-800">{deleteConfirmMachine.name}</span> from the active ice cream catalog?
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={() => setDeleteConfirmMachine(null)}
                className="px-3 py-1.5 text-slate-600"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteMachine}
                className="px-4 py-1.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg"
              >
                Archive Machine
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
