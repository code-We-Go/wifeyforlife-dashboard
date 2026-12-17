"use client";
import { ComparisonFeature, Inspo, Ipackage, PackageCard, PackageItem, PackageVariant, Partner, Playlist, Product, SupportCard, SubSubscriptionSlot } from "@/interfaces/interfaces";
import axios from "axios";
import React, { useState, useEffect } from "react";
import Swal from "sweetalert2";
import { thirdFont } from "@/app/lib/fonts";
import { UploadButton } from "@/utils/uploadthing";

interface PackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  package?: Ipackage & { _id: string };
  setPackages: React.Dispatch<React.SetStateAction<(Ipackage & { _id: string })[]>>;
}

type PackageModalTab = "basic" | "pricing" | "media" | "comparison" | "access" | "inventory";

const PackageModal = ({ isOpen, onClose, package: packageItem, setPackages }: PackageModalProps) => {
  const [activeTab, setActiveTab] = useState<PackageModalTab>("basic");
  const [saving, setSaving] = useState(false);

  // All selectable versions (variant / attribute) of a product
  const getProductVersions = (productId: string) => {
    const p: any = products.find((prod: any) => String(prod._id) === String(productId));
    if (!p) return [] as { variantName: string; attributeName: string; stock: number }[];
    return (p.variations || []).flatMap((v: any) =>
      (v.attributes || []).map((a: any) => ({
        variantName: v.name || "",
        attributeName: a.name || "",
        stock: Number(a.stock) || 0,
      }))
    ) as { variantName: string; attributeName: string; stock: number }[];
  };

  // Auto-guess AR / EN versions by attribute/variant name
  const guessEditionMap = (productId: string) => {
    const versions = getProductVersions(productId);
    const find = (re: RegExp) =>
      versions.find((v) => re.test(v.attributeName) || re.test(v.variantName));
    const ar = find(/arab|عرب|\bar\b/i);
    const en = find(/eng|انجليز|إنجليز|\ben\b/i);
    return [
      ar && { value: "ar", variantName: ar.variantName, attributeName: ar.attributeName },
      en && { value: "en", variantName: en.variantName, attributeName: en.attributeName },
    ].filter(Boolean) as { value: string; variantName?: string; attributeName: string }[];
  };

  const updateComponent = (idx: number, patch: Record<string, any>) => {
    setFormData((prev) => ({
      ...prev,
      inventoryComponents: (prev.inventoryComponents || []).map((item, i) =>
        i === idx ? { ...item, ...patch } : item
      ),
    }));
  };

  useEffect(() => {
    if (isOpen) {
      setActiveTab("basic");
    }
  }, [isOpen, packageItem?._id]);
  const [formData, setFormData] = useState<Ipackage>({
    name: "",
    imgUrl: "",
    images: [],
    arabicImgUrl: "",
    arabicImages: [],
    enableArabicEdition: false,
    enableOutlet: false,
    outletDiscountPercent: 30,
    outletImages: [],
    mobMainImage: "",
    mobImages: [],
    price: 0,
    discountedFrom: undefined,
    duration: 0,
    saving: "",
    variants: [],
    renewals: [],
    items: [],
    notes: [],
    cost: 0,
    cards: [],
    supportCards: [],
    packagePlaylists: [],
    accessAllPlaylists: false,
    packageInspos: [],
    accessAllInspos: false,
    packagePartners: [],
    accessAllPartners: false,
    packageProducts: [],
    inventoryComponents: [],
    subSubscriptionSlots: [],
    badgeLabel: "",
    calloutBadge: "",
    calloutTitle: "",
    calloutDescription: "",
    comparisonFeatures: [],
    translations: {
      ar: {
        name: "",
        partOf: "",
        saving: "",
        badgeLabel: "",
        calloutBadge: "",
        calloutTitle: "",
        calloutDescription: "",
        notes: [],
      },
    },
  });

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [inspos, setInspos] = useState<Inspo[]>([]);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [newVariant, setNewVariant] = useState<{
    price: number;
    discountedFrom?: number;
    duration: number;
    saving?: string;
    arPrice?: number;
    arDiscountedFrom?: number;
    arSaving?: string;
  }>({
    price: 0,
    discountedFrom: undefined,
    duration: 0,
    saving: "",
    arPrice: undefined,
    arDiscountedFrom: undefined,
    arSaving: "",
  });

  const [newRenewal, setNewRenewal] = useState({
    price: 0,
    duration: 0,
  });

  const [newSubSlot, setNewSubSlot] = useState<SubSubscriptionSlot>({
    role: "groom",
    maxCount: 1,
  });

  const [newComparisonFeature, setNewComparisonFeature] = useState<ComparisonFeature>({
    feature: "",
    fullValue: "",
    miniValue: "",
    translations: {
      ar: {
        feature: "",
        fullValue: "",
        miniValue: "",
      },
    },
  });
  const [editingComparisonIndex, setEditingComparisonIndex] = useState<number | null>(null);
  const [editingComparisonFeature, setEditingComparisonFeature] = useState<ComparisonFeature | null>(null);

  const [newItem, setNewItem] = useState("");
  const [newNote, setNewNote] = useState("");
  const [editingNoteIndex, setEditingNoteIndex] = useState<number | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");
  const [newCardImage, setNewCardImage] = useState("");
  const [newCardPoints, setNewCardPoints] = useState<string[]>([]);
  const [newPointText, setNewPointText] = useState("");
  const [editingCardIndex, setEditingCardIndex] = useState<number | null>(null);
  const [editingCardImage, setEditingCardImage] = useState("");
  const [editingCardPoints, setEditingCardPoints] = useState<string[]>([]);
  const [editingPointText, setEditingPointText] = useState("");

  // Support card state
  const [newSupportCard, setNewSupportCard] = useState<Omit<SupportCard, 'id'>>({
    title: "",
    description: [],
    imagePath: "",
    enable: true,
  });
  const [newSupportCardDesc, setNewSupportCardDesc] = useState("");
  const [editingSupportCardIndex, setEditingSupportCardIndex] = useState<number | null>(null);
  const [editingSupportCard, setEditingSupportCard] = useState<SupportCard | null>(null);
  const [editingSupportCardDesc, setEditingSupportCardDesc] = useState("");
  // inline desc line editing – for the editing support card form
  const [editingDescLineIndex, setEditingDescLineIndex] = useState<number | null>(null);
  const [editingDescLineText, setEditingDescLineText] = useState("");
  // inline desc line editing – for the new support card form
  const [newDescLineIndex, setNewDescLineIndex] = useState<number | null>(null);
  const [newDescLineText, setNewDescLineText] = useState("");

  useEffect(() => {
    const fetchPlaylists = async () => {
      try {
        const response = await axios.get("/api/playlists");
        setPlaylists(response.data.data || []);
      } catch (error) {
        console.error("Error fetching playlists:", error);
      }
    };
    const fetchInspos = async () => {
      try {
        const response = await axios.get("/api/inspos");
        setInspos(response.data.data || []);
      } catch (error) {
        console.error("Error fetching inspos:", error);
      }
    };
    const fetchPartners = async () => {
      try {
        const response = await axios.get("/api/partners");
        setPartners(response.data.data || []);
      } catch (error) {
        console.error("Error fetching partners:", error);
      }
    };
    const fetchProducts = async () => {
      try {
        const response = await axios.get("/api/products?all=true");
        setProducts(response.data.data || []);
      } catch (error) {
        console.error("Error fetching products:", error);
      }
    };
    fetchPlaylists();
    fetchInspos();
    fetchPartners();
    fetchProducts();
  }, []);

  useEffect(() => {
    if (packageItem) {
      // Handle potential legacy data where items might be strings instead of objects
      const formattedItems = Array.isArray(packageItem.items)
        ? packageItem.items.map(item => {
          // Check if item is already in the correct format
          if (typeof item === 'object' && item !== null && 'value' in item && 'included' in item) {
            return item as PackageItem;
          }
          // Convert string items to the new format
          return { value: String(item), included: true };
        })
        : [];

      setFormData({
        name: packageItem.name,
        imgUrl: packageItem.imgUrl,
        images: packageItem.images || [],
        arabicImgUrl: packageItem.arabicImgUrl || packageItem.translations?.ar?.imgUrl || "",
        arabicImages: packageItem.arabicImages || packageItem.translations?.ar?.images || [],
        enableArabicEdition: packageItem.enableArabicEdition ?? (packageItem.slug === "GehazBestiePlanner" || packageItem.name?.toLowerCase().includes("gehaz")),
        enableOutlet: packageItem.enableOutlet ?? false,
        outletDiscountPercent: packageItem.outletDiscountPercent ?? 30,
        outletImages: packageItem.outletImages || [],
        mobMainImage: packageItem.mobMainImage || "",
        mobImages: packageItem.mobImages || [],
        price: packageItem.price,
        discountedFrom: packageItem.discountedFrom,
        duration: packageItem.duration || 0,
        saving: packageItem.saving || "",
        variants: packageItem.variants || [],
        renewals: packageItem.renewals || [],
        items: formattedItems,
        notes: [...packageItem.notes],
        cost: packageItem.cost || 0,
        cards: packageItem.cards || [],
        supportCards: packageItem.supportCards || [],
        packagePlaylists: packageItem.packagePlaylists || [],
        accessAllPlaylists: packageItem.accessAllPlaylists || false,
        packageInspos: packageItem.packageInspos || [],
        accessAllInspos: packageItem.accessAllInspos || false,
        packagePartners: packageItem.packagePartners || [],
        accessAllPartners: packageItem.accessAllPartners || false,
        packageProducts: packageItem.packageProducts || [],
        inventoryComponents: packageItem.inventoryComponents || [],
        subSubscriptionSlots: packageItem.subSubscriptionSlots || [],
        badgeLabel: packageItem.badgeLabel || "",
        calloutBadge: packageItem.calloutBadge || "",
        calloutTitle: packageItem.calloutTitle || "",
        calloutDescription: packageItem.calloutDescription || "",
        comparisonFeatures: packageItem.comparisonFeatures || [],
        translations: packageItem.translations || {
          ar: {
            name: "",
            partOf: "",
            saving: "",
            badgeLabel: "",
            calloutBadge: "",
            calloutTitle: "",
            calloutDescription: "",
            notes: [],
          },
        },
      });
    } else {
      setFormData({
        name: "",
        imgUrl: "",
        images: [],
        arabicImgUrl: "",
        arabicImages: [],
        enableArabicEdition: false,
        mobMainImage: "",
        mobImages: [],
        price: 0,
        discountedFrom: undefined,
        duration: 0,
        saving: "",
        variants: [],
        renewals: [],
        items: [],
        notes: [],
        cost: 0,
        cards: [],
        supportCards: [],
        packagePlaylists: [],
        accessAllPlaylists: false,
        packageInspos: [],
        accessAllInspos: false,
        packagePartners: [],
        accessAllPartners: false,
        packageProducts: [],
        inventoryComponents: [],
        subSubscriptionSlots: [],
        badgeLabel: "",
        calloutBadge: "",
        calloutTitle: "",
        calloutDescription: "",
        comparisonFeatures: [],
        translations: {
          ar: {
            name: "",
            partOf: "",
            saving: "",
            badgeLabel: "",
            calloutBadge: "",
            calloutTitle: "",
            calloutDescription: "",
            notes: [],
          },
        },
      });
    }
  }, [packageItem, isOpen]);

  const updateArabicPackageField = (field: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      translations: {
        ...prev.translations,
        ar: {
          ...prev.translations?.ar,
          [field]: value,
        },
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.name.trim()) {
      setActiveTab("basic");
      Swal.fire({
        icon: "warning",
        title: "Missing Package Name",
        text: "Please enter the English package name in Basic Info.",
      });
      return;
    }
    setSaving(true);

    try {
      // Log the form data to debug
      console.log("Submitting form data:", JSON.stringify(formData, null, 2));
      console.log("Cards in form data:", formData.cards);
      console.log("Images in form data:", formData.images);

      const dataToSubmit = {
        ...formData,
        translations: {
          ...formData.translations,
          ar: {
            ...formData.translations?.ar,
            imgUrl: formData.arabicImgUrl || formData.translations?.ar?.imgUrl,
            images: (formData.arabicImages && formData.arabicImages.length > 0)
              ? formData.arabicImages
              : formData.translations?.ar?.images,
          }
        }
      };

      if (packageItem) {
        // Update existing package
        const response = await axios.put(`/api/packages?packageID=${packageItem._id}`, dataToSubmit);
        console.log("Update response:", response.data);
        console.log("Updated package data:", response.data.data);

        if (response.status === 200) {
          setPackages((prevPackages) =>
            prevPackages.map((p) =>
              p._id === packageItem._id ? response.data.data : p
            )
          );

          Swal.fire({
            background: '#FFFFF',
            color: 'black',
            toast: false,
            iconColor: '#473728',
            position: 'bottom-right',
            text: 'PACKAGE UPDATED SUCCESSFULLY',
            showConfirmButton: false,
            timer: 2000,
            customClass: {
              popup: 'no-rounded-corners small-popup',
            },
          });
        }
      } else {
        // Create new package
        const response = await axios.post("/api/packages", dataToSubmit);
        console.log("Create response:", response.data);
        console.log("Created package data:", response.data.data);

        if (response.status === 201) {
          setPackages((prevPackages) => [response.data.data, ...prevPackages]);

          Swal.fire({
            background: '#FFFFF',
            color: 'black',
            toast: false,
            iconColor: '#473728',
            position: 'bottom-right',
            text: 'PACKAGE CREATED SUCCESSFULLY',
            showConfirmButton: false,
            timer: 2000,
            customClass: {
              popup: 'no-rounded-corners small-popup',
            },
          });
        }
      }

      onClose();
    } catch (error: any) {
      console.error("Error saving package:", error);
      console.error("Error details:", error.response?.data || error.message);
      console.error("Error response:", error.response);
      Swal.fire({
        background: '#FFFFF',
        color: 'black',
        toast: false,
        iconColor: '#473728',
        position: 'bottom-right',
        text: 'SAVE FAILED',
        showConfirmButton: false,
        timer: 2000,
        customClass: {
          popup: 'no-rounded-corners small-popup',
        },
      });
    } finally {
      setSaving(false);
    }
  };

  const addItem = () => {
    if (newItem.trim()) {
      setFormData(prev => ({
        ...prev,
        items: [...prev.items, { value: newItem.trim(), included: true }]
      }));
      setNewItem("");
    }
  };

  const removeItem = (index: number) => {
    setFormData(prev => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index)
    }));
  };

  const addNote = () => {
    if (newNote.trim()) {
      setFormData(prev => ({
        ...prev,
        notes: [...prev.notes, newNote.trim()]
      }));
      setNewNote("");
    }
  };
  const editNote = (index: number) => {
    if (editingNoteText.trim()) {
      setFormData(prev => ({
        ...prev,
        notes: prev.notes.map((note, i) => i === index ? editingNoteText.trim() : note)
      }));
      setEditingNoteIndex(null);
      setEditingNoteText("");
    }
  };

  const startEditNote = (index: number, noteText: string) => {
    setEditingNoteIndex(index);
    setEditingNoteText(noteText);
  };

  const cancelEditNote = () => {
    setEditingNoteIndex(null);
    setEditingNoteText("");
  };

  const removeNote = (index: number) => {
    setFormData(prev => ({
      ...prev,
      notes: prev.notes.filter((_, i) => i !== index)
    }));
  };

  // Variant management functions
  const addVariant = () => {
    if (newVariant.price > 0 && newVariant.duration > 0) {
      const variantToAdd: PackageVariant = {
        price: newVariant.price,
        discountedFrom: newVariant.discountedFrom,
        duration: newVariant.duration,
        saving: newVariant.saving || undefined,
        translations: {
          ar: {
            price: newVariant.arPrice,
            discountedFrom: newVariant.arDiscountedFrom,
            saving: newVariant.arSaving || undefined,
          },
        },
      };
      setFormData(prev => ({
        ...prev,
        variants: [...(prev.variants || []), variantToAdd]
      }));
      setNewVariant({
        price: 0,
        discountedFrom: undefined,
        duration: 0,
        saving: "",
        arPrice: undefined,
        arDiscountedFrom: undefined,
        arSaving: "",
      });
    }
  };

  const removeVariant = (index: number) => {
    setFormData(prev => ({
      ...prev,
      variants: (prev.variants || []).filter((_, i) => i !== index)
    }));
  };

  // Renewal management functions
  const addRenewal = () => {
    if (newRenewal.price > 0 && newRenewal.duration > 0) {
      setFormData(prev => ({
        ...prev,
        renewals: [...(prev.renewals || []), { ...newRenewal }]
      }));
      setNewRenewal({ price: 0, duration: 0 });
    }
  };

  const removeRenewal = (index: number) => {
    setFormData(prev => ({
      ...prev,
      renewals: (prev.renewals || []).filter((_, i) => i !== index)
    }));
  };

  // Sub Slot management functions
  const addSubSlot = () => {
    if (newSubSlot.maxCount > 0) {
      setFormData(prev => ({
        ...prev,
        subSubscriptionSlots: [...(prev.subSubscriptionSlots || []), { ...newSubSlot }]
      }));
      setNewSubSlot({ role: "groom", maxCount: 1 });
    }
  };

  const removeSubSlot = (index: number) => {
    setFormData(prev => ({
      ...prev,
      subSubscriptionSlots: (prev.subSubscriptionSlots || []).filter((_, i) => i !== index)
    }));
  };

  // Comparison Feature management functions
  const addComparisonFeature = () => {
    if (newComparisonFeature.feature.trim() && newComparisonFeature.fullValue.trim() && newComparisonFeature.miniValue.trim()) {
      const arFeature = newComparisonFeature.translations?.ar?.feature?.trim() || "";
      const arFullValue = newComparisonFeature.translations?.ar?.fullValue?.trim() || "";
      const arMiniValue = newComparisonFeature.translations?.ar?.miniValue?.trim() || "";

      const featureToAdd: ComparisonFeature = {
        feature: newComparisonFeature.feature.trim(),
        fullValue: newComparisonFeature.fullValue.trim(),
        miniValue: newComparisonFeature.miniValue.trim(),
        ...(arFeature || arFullValue || arMiniValue
          ? {
            translations: {
              ar: {
                feature: arFeature || undefined,
                fullValue: arFullValue || undefined,
                miniValue: arMiniValue || undefined,
              },
            },
          }
          : {}),
      };

      setFormData(prev => ({
        ...prev,
        comparisonFeatures: [...(prev.comparisonFeatures || []), featureToAdd]
      }));
      setNewComparisonFeature({
        feature: "",
        fullValue: "",
        miniValue: "",
        translations: {
          ar: {
            feature: "",
            fullValue: "",
            miniValue: "",
          },
        },
      });
    }
  };

  const removeComparisonFeature = (index: number) => {
    setFormData(prev => ({
      ...prev,
      comparisonFeatures: (prev.comparisonFeatures || []).filter((_, i) => i !== index)
    }));
  };

  const startEditComparisonFeature = (index: number, feature: ComparisonFeature) => {
    setEditingComparisonIndex(index);
    setEditingComparisonFeature({
      ...feature,
      translations: {
        ar: {
          feature: feature.translations?.ar?.feature || "",
          fullValue: feature.translations?.ar?.fullValue || "",
          miniValue: feature.translations?.ar?.miniValue || "",
        },
      },
    });
  };

  const saveEditComparisonFeature = (index: number) => {
    if (editingComparisonFeature && editingComparisonFeature.feature.trim() && editingComparisonFeature.fullValue.trim() && editingComparisonFeature.miniValue.trim()) {
      const arFeature = editingComparisonFeature.translations?.ar?.feature?.trim() || "";
      const arFullValue = editingComparisonFeature.translations?.ar?.fullValue?.trim() || "";
      const arMiniValue = editingComparisonFeature.translations?.ar?.miniValue?.trim() || "";

      const updatedFeature: ComparisonFeature = {
        ...editingComparisonFeature,
        feature: editingComparisonFeature.feature.trim(),
        fullValue: editingComparisonFeature.fullValue.trim(),
        miniValue: editingComparisonFeature.miniValue.trim(),
        ...(arFeature || arFullValue || arMiniValue
          ? {
            translations: {
              ar: {
                feature: arFeature || undefined,
                fullValue: arFullValue || undefined,
                miniValue: arMiniValue || undefined,
              },
            },
          }
          : {}),
      };

      setFormData(prev => ({
        ...prev,
        comparisonFeatures: (prev.comparisonFeatures || []).map((cf, i) => i === index ? updatedFeature : cf)
      }));
      setEditingComparisonIndex(null);
      setEditingComparisonFeature(null);
    }
  };

  const cancelEditComparisonFeature = () => {
    setEditingComparisonIndex(null);
    setEditingComparisonFeature(null);
  };

  // Card management functions
  const addCard = () => {
    if (newCardImage.trim() && newCardPoints.length > 0) {
      const newCard: PackageCard = {
        image: newCardImage.trim(),
        points: [...newCardPoints]
      };
      setFormData(prev => ({
        ...prev,
        cards: [...prev.cards, newCard]
      }));
      setNewCardImage("");
      setNewCardPoints([]);
    }
  };

  const addPointToNewCard = () => {
    if (newPointText.trim()) {
      setNewCardPoints(prev => [...prev, newPointText.trim()]);
      setNewPointText("");
    }
  };

  const removePointFromNewCard = (index: number) => {
    setNewCardPoints(prev => prev.filter((_, i) => i !== index));
  };

  const removeCard = (index: number) => {
    setFormData(prev => ({
      ...prev,
      cards: prev.cards.filter((_, i) => i !== index)
    }));
  };

  const startEditCard = (index: number, card: PackageCard) => {
    setEditingCardIndex(index);
    setEditingCardImage(card.image);
    setEditingCardPoints([...card.points]);
  };

  const editCard = (index: number) => {
    if (editingCardImage.trim() && editingCardPoints.length > 0) {
      setFormData(prev => ({
        ...prev,
        cards: prev.cards.map((card, i) => i === index ? {
          image: editingCardImage.trim(),
          points: [...editingCardPoints]
        } : card)
      }));
      setEditingCardIndex(null);
      setEditingCardImage("");
      setEditingCardPoints([]);
    }
  };

  const addPointToEditingCard = () => {
    if (editingPointText.trim()) {
      setEditingCardPoints(prev => [...prev, editingPointText.trim()]);
      setEditingPointText("");
    }
  };

  const removePointFromEditingCard = (index: number) => {
    setEditingCardPoints(prev => prev.filter((_, i) => i !== index));
  };

  const cancelEditCard = () => {
    setEditingCardIndex(null);
    setEditingCardImage("");
    setEditingCardPoints([]);
    setEditingPointText("");
  };

  // Image management functions
  const addImage = (url: string) => {
    if (url.trim()) {
      setFormData(prev => ({
        ...prev,
        images: [...prev.images, url.trim()]
      }));
    }
  };

  const removeImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== index)
    }));
  };

  const addMobImage = (url: string) => {
    if (url.trim()) {
      setFormData(prev => ({
        ...prev,
        mobImages: [...(prev.mobImages || []), url.trim()]
      }));
    }
  };

  const removeMobImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      mobImages: (prev.mobImages || []).filter((_, i) => i !== index)
    }));
  };

  const addArabicImage = (url: string) => {
    if (url.trim()) {
      setFormData(prev => ({
        ...prev,
        arabicImages: [...(prev.arabicImages || []), url.trim()]
      }));
    }
  };

  const removeArabicImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      arabicImages: (prev.arabicImages || []).filter((_, i) => i !== index)
    }));
  };

  const addOutletImage = (url: string) => {
    if (url.trim()) {
      setFormData(prev => ({
        ...prev,
        outletImages: [...(prev.outletImages || []), url.trim()]
      }));
    }
  };

  const removeOutletImage = (index: number) => {
    setFormData(prev => ({
      ...prev,
      outletImages: (prev.outletImages || []).filter((_, i) => i !== index)
    }));
  };

  // Support card handlers
  const addSupportCard = () => {
    if (newSupportCard.title.trim() && newSupportCard.imagePath.trim()) {
      const nextId = formData.supportCards.length > 0
        ? Math.max(...formData.supportCards.map(sc => sc.id)) + 1
        : 1;
      const card: SupportCard = {
        id: nextId,
        title: newSupportCard.title.trim(),
        description: [...newSupportCard.description],
        imagePath: newSupportCard.imagePath.trim(),
        enable: newSupportCard.enable !== false,
      };
      setFormData(prev => ({ ...prev, supportCards: [...prev.supportCards, card] }));
      setNewSupportCard({ title: "", description: [], imagePath: "", enable: true });
      setNewSupportCardDesc("");
    }
  };

  const addDescToNewSupportCard = () => {
    if (newSupportCardDesc.trim()) {
      setNewSupportCard(prev => ({ ...prev, description: [...prev.description, newSupportCardDesc.trim()] }));
      setNewSupportCardDesc("");
    }
  };

  const removeDescFromNewSupportCard = (index: number) => {
    setNewSupportCard(prev => ({ ...prev, description: prev.description.filter((_, i) => i !== index) }));
  };

  const removeSupportCard = (index: number) => {
    setFormData(prev => ({ ...prev, supportCards: prev.supportCards.filter((_, i) => i !== index) }));
  };

  const startEditSupportCard = (index: number, card: SupportCard) => {
    setEditingSupportCardIndex(index);
    setEditingSupportCard({ ...card, description: [...card.description] });
    setEditingSupportCardDesc("");
  };

  const saveEditSupportCard = (index: number) => {
    if (editingSupportCard && editingSupportCard.title.trim() && editingSupportCard.imagePath.trim()) {
      setFormData(prev => ({
        ...prev,
        supportCards: prev.supportCards.map((sc, i) => i === index ? editingSupportCard : sc)
      }));
      setEditingSupportCardIndex(null);
      setEditingSupportCard(null);
      setEditingSupportCardDesc("");
    }
  };

  const cancelEditSupportCard = () => {
    setEditingSupportCardIndex(null);
    setEditingSupportCard(null);
    setEditingSupportCardDesc("");
  };

  const addDescToEditingSupportCard = () => {
    if (editingSupportCardDesc.trim() && editingSupportCard) {
      setEditingSupportCard(prev => prev ? { ...prev, description: [...prev.description, editingSupportCardDesc.trim()] } : prev);
      setEditingSupportCardDesc("");
    }
  };

  const removeDescFromEditingSupportCard = (index: number) => {
    setEditingSupportCard(prev => prev ? { ...prev, description: prev.description.filter((_, i) => i !== index) } : prev);
  };

  const startEditDescLine = (li: number, text: string) => {
    setEditingDescLineIndex(li);
    setEditingDescLineText(text);
  };
  const saveEditDescLine = (li: number) => {
    if (editingDescLineText.trim() && editingSupportCard) {
      setEditingSupportCard(prev => prev ? {
        ...prev,
        description: prev.description.map((d, i) => i === li ? editingDescLineText.trim() : d)
      } : prev);
      setEditingDescLineIndex(null);
      setEditingDescLineText("");
    }
  };
  const cancelEditDescLine = () => {
    setEditingDescLineIndex(null);
    setEditingDescLineText("");
  };

  const startEditNewDescLine = (li: number, text: string) => {
    setNewDescLineIndex(li);
    setNewDescLineText(text);
  };
  const saveEditNewDescLine = (li: number) => {
    if (newDescLineText.trim()) {
      setNewSupportCard(prev => ({
        ...prev,
        description: prev.description.map((d, i) => i === li ? newDescLineText.trim() : d)
      }));
      setNewDescLineIndex(null);
      setNewDescLineText("");
    }
  };
  const cancelEditNewDescLine = () => {
    setNewDescLineIndex(null);
    setNewDescLineText("");
  };


  const tabs: { key: PackageModalTab; label: string }[] = [
    { key: "basic", label: "Basic Info" },
    { key: "pricing", label: "Pricing & Variants" },
    { key: "media", label: "Media & Editions" },
    { key: "comparison", label: "Comparison" },
    { key: "access", label: "Access & Content" },
    {
      key: "inventory",
      label: `Linked Products (${(formData.inventoryComponents || []).length})`,
    },
  ];

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 lg:pl-72.5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-[88vh] max-h-[820px] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white text-left text-gray-700 shadow-xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-gray-900">
              {packageItem
                ? `Edit Package: ${formData.name || "Untitled"}`
                : "Add New Package"}
            </h2>
            <p className="text-xs text-gray-500">
              {packageItem ? `ID: ${packageItem._id} • ` : ""}
              {Number(formData.price || 0).toLocaleString()} LE • {formData.duration || 0} Months
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Close
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-gray-200 bg-gray-50 px-6 py-2.5">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${active
                  ? "bg-primary text-white shadow-sm"
                  : "bg-white text-gray-700 hover:bg-gray-100"
                  }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <form
          id="package-modal-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 overflow-y-auto px-6 py-5 space-y-5"
        >
          {/* TAB 1: BASIC INFO */}
          {activeTab === "basic" && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Package Name (English) *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-primary mb-1 flex items-center justify-between">
                    <span>Arabic Package Name</span>
                    <span className="text-xs text-primary font-normal">اسم الباقة بالعربية</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formData.translations?.ar?.name || ""}
                    onChange={(e) => updateArabicPackageField("name", e.target.value)}
                    placeholder="اسم الباقة باللغة العربية"
                    className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                  />
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <label className="block text-sm font-medium text-primary mb-1">
                  Badge & Callout Details (English & Arabic)
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Badge Label (English)
                    </label>
                    <input
                      type="text"
                      value={formData.badgeLabel || ""}
                      onChange={(e) => setFormData(prev => ({ ...prev, badgeLabel: e.target.value }))}
                      placeholder="e.g., Popular"
                      className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1 flex items-center justify-between">
                      <span>Badge Label (Arabic)</span>
                      <span className="text-[10px] text-primary">شارة الباقة</span>
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={formData.translations?.ar?.badgeLabel || ""}
                      onChange={(e) => updateArabicPackageField("badgeLabel", e.target.value)}
                      placeholder="مثال: الأكثر طلباً"
                      className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Callout Badge (English)
                    </label>
                    <input
                      type="text"
                      value={formData.calloutBadge || ""}
                      onChange={(e) => setFormData(prev => ({ ...prev, calloutBadge: e.target.value }))}
                      placeholder="e.g., Limited Offer"
                      className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1 flex items-center justify-between">
                      <span>Callout Badge (Arabic)</span>
                      <span className="text-[10px] text-primary">شارة التمييز</span>
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={formData.translations?.ar?.calloutBadge || ""}
                      onChange={(e) => updateArabicPackageField("calloutBadge", e.target.value)}
                      placeholder="مثال: عرض محدود"
                      className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Callout Title (English)
                    </label>
                    <input
                      type="text"
                      value={formData.calloutTitle || ""}
                      onChange={(e) => setFormData(prev => ({ ...prev, calloutTitle: e.target.value }))}
                      placeholder="e.g., Special Package Bonus"
                      className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1 flex items-center justify-between">
                      <span>Callout Title (Arabic)</span>
                      <span className="text-[10px] text-primary">عنوان التمييز</span>
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={formData.translations?.ar?.calloutTitle || ""}
                      onChange={(e) => updateArabicPackageField("calloutTitle", e.target.value)}
                      placeholder="عنوان التمييز بالعربية"
                      className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm text-right"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Callout Description (English)
                    </label>
                    <textarea
                      value={formData.calloutDescription || ""}
                      onChange={(e) => setFormData(prev => ({ ...prev, calloutDescription: e.target.value }))}
                      placeholder="Callout description..."
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1 flex items-center justify-between">
                      <span>Callout Description (Arabic)</span>
                      <span className="text-[10px] text-primary">وصف التمييز</span>
                    </label>
                    <textarea
                      dir="rtl"
                      value={formData.translations?.ar?.calloutDescription || ""}
                      onChange={(e) => updateArabicPackageField("calloutDescription", e.target.value)}
                      placeholder="وصف التمييز بالعربية..."
                      rows={2}
                      className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm text-right"
                    />
                  </div>
                </div>
              </div>


              <div>
                <label className="block text-sm font-medium text-primary mb-1">
                  Notes
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Add a note"
                    className="flex-1 px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), addNote())}
                  />
                  <button
                    type="button"
                    onClick={addNote}
                    className="px-4 py-2 bg-primary text-white rounded-md hover:bg-secondary"
                  >
                    Add
                  </button>
                </div>
                <div className="space-y-1">
                  {formData.notes.map((note, index) => (
                    <div key={index} className="flex items-center gap-2 p-2 bg-white border border-gray-300 rounded">
                      {editingNoteIndex === index ? (
                        <>
                          <input
                            type="text"
                            value={editingNoteText}
                            onChange={(e) => setEditingNoteText(e.target.value)}
                            className="flex-1 px-2 py-1 border border-gray-300 bg-white rounded focus:outline-none focus:ring-2 focus:ring-primaryLight"
                            onKeyPress={(e) => e.key === 'Enter' && (e.preventDefault(), editNote(index))}
                            onKeyDown={(e) => e.key === 'Escape' && cancelEditNote()}
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => editNote(index)}
                            className="text-green-500 hover:text-green-700"
                            title="Save"
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={cancelEditNote}
                            className="text-gray-500 hover:text-gray-700"
                            title="Cancel"
                          >
                            ✗
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1">{note}</span>
                          <button
                            type="button"
                            onClick={() => startEditNote(index, note)}
                            className="text-blue-500 hover:text-blue-700"
                            title="Edit"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => removeNote(index)}
                            className="text-red-500 hover:text-red-700"
                            title="Delete"
                          >
                            ✕
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* TAB 2: PRICING & VARIANTS */}
          {activeTab === "pricing" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Default Price (LE) *
                  </label>
                  <input
                    type="number"
                    value={formData.price}
                    onChange={(e) => setFormData(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    min="0"
                    step="0.01"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Discounted From (LE)
                  </label>
                  <input
                    type="number"
                    value={formData.discountedFrom !== undefined && formData.discountedFrom !== null ? formData.discountedFrom : ""}
                    onChange={(e) => {
                      const val = e.target.value;
                      setFormData(prev => ({
                        ...prev,
                        discountedFrom: val === "" ? undefined : parseFloat(val) || 0
                      }));
                    }}
                    placeholder="e.g., 2000"
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    min="0"
                    step="0.01"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Cost (LE)
                  </label>
                  <input
                    type="number"
                    value={formData.cost || 0}
                    onChange={(e) => setFormData(prev => ({ ...prev, cost: parseFloat(e.target.value) || 0 }))}
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    min="0"
                    step="0.01"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Saving Text (English)
                  </label>
                  <input
                    type="text"
                    value={formData.saving}
                    onChange={(e) => setFormData(prev => ({ ...prev, saving: e.target.value }))}
                    placeholder="e.g., Save 20%"
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-primary mb-1 flex items-center justify-between">
                    <span>Saving Text (Arabic)</span>
                    <span className="text-xs text-primary font-normal">نص التوفير بالعربية</span>
                  </label>
                  <input
                    type="text"
                    dir="rtl"
                    value={formData.translations?.ar?.saving || ""}
                    onChange={(e) => updateArabicPackageField("saving", e.target.value)}
                    placeholder="مثال: وفر 20%"
                    className="w-full px-3 py-2 border border-amber-300 bg-amber-50/40 rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-primary mb-1">
                    Default Duration (Months) *
                  </label>
                  <input
                    type="number"
                    value={formData.duration}
                    onChange={(e) => setFormData(prev => ({ ...prev, duration: parseInt(e.target.value) || 0 }))}
                    placeholder="e.g., 1, 3, 6"
                    className="w-full px-3 py-2 border border-gray-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    required
                  />
                </div>
              </div>

              <div className="p-3 bg-amber-50/50 border border-amber-300 rounded-lg">
                <h4 className="text-sm font-semibold text-primary mb-2 flex items-center justify-between">
                  <span>Arabic Edition Pricing (Optional)</span>
                  <span className="text-xs text-primary font-normal">تسعير النسخة العربية (اختياري - يترك فارغاً لاستخدام السعر الأصلي)</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Arabic Price (LE) / السعر بالعربي
                    </label>
                    <input
                      type="number"
                      value={formData.translations?.ar?.price !== undefined && formData.translations?.ar?.price !== null ? formData.translations.ar.price : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateArabicPackageField("price", val === "" ? undefined : parseFloat(val) || 0);
                      }}
                      placeholder={formData.price ? `Default: ${formData.price} LE` : "Leave empty to use default"}
                      className="w-full px-3 py-2 border border-amber-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                      min="0"
                      step="0.01"
                    />
                    <span className="text-[11px] text-gray-500">Leave empty to use default ({formData.price || 0} LE)</span>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-primary mb-1">
                      Arabic Discounted From (LE) / السعر قبل الخصم بالعربي
                    </label>
                    <input
                      type="number"
                      value={formData.translations?.ar?.discountedFrom !== undefined && formData.translations?.ar?.discountedFrom !== null ? formData.translations.ar.discountedFrom : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateArabicPackageField("discountedFrom", val === "" ? undefined : parseFloat(val) || 0);
                      }}
                      placeholder={formData.discountedFrom ? `Default: ${formData.discountedFrom} LE` : "e.g., 2500"}
                      className="w-full px-3 py-2 border border-amber-300 bg-white rounded-md focus:outline-none focus:ring-2 focus:ring-primaryLight text-sm"
                      min="0"
                      step="0.01"
                    />
                    <span className="text-[11px] text-gray-500">Leave empty to use default ({formData.discountedFrom || "None"})</span>
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <label className="block text-sm font-medium text-primary mb-1">
                  Package Variants
                </label>

                <div className="space-y-2">
                  {(formData.variants || []).map((variant, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-3 p-2 bg-white border border-gray-300 rounded text-sm">
                      <div>
                        <span className="font-semibold">Duration:</span> {variant.duration} Months
                      </div>
                      <div>
                        <span className="font-semibold">Price:</span> {variant.price} LE
                      </div>
                      {variant.discountedFrom !== undefined && variant.discountedFrom > 0 && (
                        <div className="line-through text-gray-500">
                          {variant.discountedFrom} LE
                        </div>
                      )}
                      {variant.saving && (
                        <div className="text-green-600 font-medium">
                          {variant.saving}
                        </div>
                      )}
                      {variant.translations?.ar?.price !== undefined && variant.translations.ar.price > 0 && (
                        <div className="bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded text-xs border border-amber-300">
                          <span className="font-semibold">AR Price:</span> {variant.translations.ar.price} LE
                          {variant.translations.ar.discountedFrom ? ` (from ${variant.translations.ar.discountedFrom})` : ""}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => removeVariant(index)}
                        className="text-red-500 hover:text-red-700 ml-auto"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                  <div>
                    <input
                      type="number"
                      placeholder="Months *"
                      value={newVariant.duration || ""}
                      onChange={(e) => setNewVariant(prev => ({ ...prev, duration: parseInt(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="Price (LE) *"
                      value={newVariant.price || ""}
                      onChange={(e) => setNewVariant(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="Disc. From (LE)"
                      value={newVariant.discountedFrom !== undefined ? newVariant.discountedFrom : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewVariant(prev => ({ ...prev, discountedFrom: val === "" ? undefined : parseFloat(val) || 0 }));
                      }}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      placeholder="Saving Text"
                      value={newVariant.saving}
                      onChange={(e) => setNewVariant(prev => ({ ...prev, saving: e.target.value }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div>
                    <input
                      type="number"
                      placeholder="AR Price (LE)"
                      value={newVariant.arPrice !== undefined ? newVariant.arPrice : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewVariant(prev => ({ ...prev, arPrice: val === "" ? undefined : parseFloat(val) || 0 }));
                      }}
                      className="w-full px-2 py-1 border border-amber-300 bg-amber-50/50 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="AR Disc. From"
                      value={newVariant.arDiscountedFrom !== undefined ? newVariant.arDiscountedFrom : ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        setNewVariant(prev => ({ ...prev, arDiscountedFrom: val === "" ? undefined : parseFloat(val) || 0 }));
                      }}
                      className="w-full px-2 py-1 border border-amber-300 bg-amber-50/50 rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                    <button
                      type="button"
                      onClick={addVariant}
                      className="px-3 py-1 bg-primary text-white rounded text-xs hover:bg-secondary flex-shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <label className="block text-sm font-medium text-primary mb-1">
                  Package Renewals
                </label>

                <div className="space-y-2">
                  {(formData.renewals || []).map((renewal, index) => (
                    <div key={index} className="flex items-center gap-4 p-2 bg-white border border-gray-300 rounded text-sm">
                      <div className="flex-1">
                        <span className="font-semibold">Duration:</span> {renewal.duration} Months
                      </div>
                      <div className="flex-1">
                        <span className="font-semibold">Price:</span> {renewal.price} LE
                      </div>
                      <button
                        type="button"
                        onClick={() => removeRenewal(index)}
                        className="text-red-500 hover:text-red-700"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="number"
                      placeholder="Months"
                      value={newRenewal.duration || ""}
                      onChange={(e) => setNewRenewal(prev => ({ ...prev, duration: parseInt(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Price"
                      value={newRenewal.price || ""}
                      onChange={(e) => setNewRenewal(prev => ({ ...prev, price: parseFloat(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                    />
                    <button
                      type="button"
                      onClick={addRenewal}
                      className="px-3 py-1 bg-primary text-white rounded text-xs hover:bg-secondary"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <label className="block text-sm font-medium text-primary mb-1">
                  Sub-Subscription Slots
                </label>

                <div className="space-y-2">
                  {(formData.subSubscriptionSlots || []).map((slot, index) => (
                    <div key={index} className="flex items-center gap-4 p-2 bg-white border border-gray-300 rounded text-sm">
                      <div className="flex-1">
                        <span className="font-semibold">Role:</span> <span className="capitalize">{slot.role}</span>
                      </div>
                      <div className="flex-1">
                        <span className="font-semibold">Max Count:</span> {slot.maxCount}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSubSlot(index)}
                        className="text-red-500 hover:text-red-700"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <select
                      value={newSubSlot.role}
                      onChange={(e) => setNewSubSlot(prev => ({ ...prev, role: e.target.value as "groom" | "bridesmaids" }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight capitalize"
                    >
                      <option value="groom">Groom</option>
                      <option value="bridesmaids">Bridesmaids</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Max Count"
                      value={newSubSlot.maxCount || ""}
                      onChange={(e) => setNewSubSlot(prev => ({ ...prev, maxCount: parseInt(e.target.value) || 0 }))}
                      className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-sm focus:outline-none focus:ring-2 focus:ring-primaryLight"
                      min="1"
                    />
                    <button
                      type="button"
                      onClick={addSubSlot}
                      className="px-3 py-1 bg-primary text-white rounded text-xs hover:bg-secondary"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>


            </div>
          )}

          {/* TAB 3: MEDIA & EDITIONS */}
          {activeTab === "media" && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-primary mb-1">
                  Main Image *
                </label>
                {formData.imgUrl && (
                  <div className="mb-2">
                    <img
                      src={formData.imgUrl}
                      alt="Package"
                      className="w-32 h-32 object-cover rounded border border-gray-300"
                    />
                  </div>
                )}
                <UploadButton
                  endpoint="mediaUploader"
                  onClientUploadComplete={(res) => {
                    if (res && res.length > 0) {
                      setFormData(prev => ({ ...prev, imgUrl: res[0].url }));
                    }
                  }}
                  onUploadError={(error: Error) => {
                    console.error("Upload error:", error);
                    alert(`ERROR! ${error.message}`);
                  }}
                  className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-primary mb-1">
                  Mobile Main Image
                </label>
                {formData.mobMainImage && (
                  <div className="mb-2">
                    <img
                      src={formData.mobMainImage}
                      alt="Mobile Package"
                      className="w-32 h-32 object-cover rounded border border-gray-300"
                    />
                  </div>
                )}
                <UploadButton
                  endpoint="mediaUploader"
                  onClientUploadComplete={(res) => {
                    if (res && res.length > 0) {
                      setFormData(prev => ({ ...prev, mobMainImage: res[0].url }));
                    }
                  }}
                  onUploadError={(error: Error) => {
                    console.error("Upload error:", error);
                    alert(`ERROR! ${error.message}`);
                  }}
                  className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-primary mb-1">
                  Additional Images
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {formData.images.map((image, index) => (
                    <div key={index} className="relative w-24 h-24 border border-gray-300 rounded overflow-hidden">
                      <img
                        src={image}
                        alt={`Package Image ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeImage(index)}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                        title="Remove Image"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <UploadButton
                  endpoint="mediaUploader"
                  onClientUploadComplete={(res) => {
                    if (res && res.length > 0) {
                      // Add all uploaded images to the images array
                      res.forEach(file => {
                        addImage(file.url);
                      });
                    }
                  }}
                  onUploadError={(error: Error) => {
                    console.error("Upload error:", error);
                    alert(`ERROR! ${error.message}`);
                  }}
                  className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-primary mb-1">
                  Additional Mobile Images
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {(formData.mobImages || []).map((image, index) => (
                    <div key={index} className="relative w-24 h-24 border border-gray-300 rounded overflow-hidden">
                      <img
                        src={image}
                        alt={`Mobile Package Image ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removeMobImage(index)}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                        title="Remove Image"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
                <UploadButton
                  endpoint="mediaUploader"
                  onClientUploadComplete={(res) => {
                    if (res && res.length > 0) {
                      res.forEach(file => {
                        addMobImage(file.url);
                      });
                    }
                  }}
                  onUploadError={(error: Error) => {
                    console.error("Upload error:", error);
                    alert(`ERROR! ${error.message}`);
                  }}
                  className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                />
              </div>


              {/* Arabic Edition Controls & Photos */}
              <div className="p-4 border-2 border-gray-200 bg-primary/5 rounded-xl space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-base font-bold text-primary">
                      Arabic Edition (النسخة العربية)
                    </label>
                    <p className="text-xs text-primary/70">
                      Allow customers to choose the Arabic planner edition on the package page with Arabic photos.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.enableArabicEdition ?? false}
                      onChange={(e) => setFormData(prev => ({ ...prev, enableArabicEdition: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                  </label>
                </div>

                {formData.enableArabicEdition && (
                  <div className="space-y-4 pt-3 border-t border-gray-200">
                    {/* Arabic Main Cover */}
                    <div>
                      <label className="block text-sm font-medium text-primary mb-1">
                        Arabic Main Cover Image (الغلاف العربي الرئيسي)
                      </label>
                      {formData.arabicImgUrl && (
                        <div className="relative w-32 h-32 mb-2 rounded border border-gray-300 overflow-hidden">
                          <img
                            src={formData.arabicImgUrl}
                            alt="Arabic Package Main"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setFormData(prev => ({ ...prev, arabicImgUrl: "" }))}
                            className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                            title="Remove Arabic Main Image"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                      <UploadButton
                        endpoint="mediaUploader"
                        onClientUploadComplete={(res) => {
                          if (res && res.length > 0) {
                            setFormData(prev => ({ ...prev, arabicImgUrl: res[0].url }));
                          }
                        }}
                        onUploadError={(error: Error) => {
                          console.error("Upload error:", error);
                          alert(`ERROR! ${error.message}`);
                        }}
                        className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                      />
                    </div>

                    {/* Arabic Additional Images */}
                    <div>
                      <label className="block text-sm font-medium text-primary mb-1">
                        Arabic Additional Images (صور البلانر باللغة العربية)
                      </label>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {(formData.arabicImages || []).map((image, index) => (
                          <div key={index} className="relative w-24 h-24 border border-gray-300 rounded overflow-hidden">
                            <img
                              src={image}
                              alt={`Arabic Package Image ${index + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeArabicImage(index)}
                              className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                              title="Remove Image"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <UploadButton
                        endpoint="mediaUploader"
                        onClientUploadComplete={(res) => {
                          if (res && res.length > 0) {
                            res.forEach(file => {
                              addArabicImage(file.url);
                            });
                          }
                        }}
                        onUploadError={(error: Error) => {
                          console.error("Upload error:", error);
                          alert(`ERROR! ${error.message}`);
                        }}
                        className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                      />
                    </div>
                  </div>
                )}
              </div>


              {/* Outlet Option (English Edition Only) */}
              <div className="p-4 border border-emerald-600/30 rounded-lg bg-emerald-50/40 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-sm font-bold text-primary">
                      Enable Outlet Option — English Edition Only (أوتلت للنسخة الإنجليزية)
                    </label>
                    <p className="text-xs text-primary/70">
                      Shows a Brand New vs Outlet (Ready to ship) toggle under Planner Edition when English is selected, applying the discount and swapping to Outlet photos.
                    </p>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.enableOutlet ?? false}
                      onChange={(e) => setFormData(prev => ({ ...prev, enableOutlet: e.target.checked }))}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                  </label>
                </div>

                {formData.enableOutlet && (
                  <div className="space-y-4 pt-3 border-t border-emerald-600/20">
                    <div className="max-w-xs">
                      <label className="block text-sm font-medium text-primary mb-1">
                        Outlet Discount Percentage (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={formData.outletDiscountPercent ?? 30}
                        onChange={(e) =>
                          setFormData(prev => ({
                            ...prev,
                            outletDiscountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-full px-3 py-2 border border-primary/40 rounded-md bg-white text-primary"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-primary mb-1">
                        Outlet Sample Images (صور عيوب الأوتلت الحقيقية)
                      </label>
                      <div className="flex flex-wrap gap-2 mb-2">
                        {(formData.outletImages || []).map((image, index) => (
                          <div key={index} className="relative w-24 h-24 border border-gray-300 rounded overflow-hidden">
                            <img
                              src={image}
                              alt={`Outlet Image ${index + 1}`}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => removeOutletImage(index)}
                              className="absolute top-1 right-1 bg-red-500 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs"
                              title="Remove Outlet Image"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                      <UploadButton
                        endpoint="mediaUploader"
                        onClientUploadComplete={(res) => {
                          if (res && res.length > 0) {
                            res.forEach(file => {
                              addOutletImage(file.url);
                            });
                          }
                        }}
                        onUploadError={(error: Error) => {
                          console.error("Upload error:", error);
                          alert(`ERROR! ${error.message}`);
                        }}
                        className="mt-2 bg-primary w-fit rounded-md px-2 text-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: COMPARISON FEATURES */}
          {activeTab === "comparison" && (
            <div className="space-y-5">
              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-primary">
                    Comparison Features
                  </label>
                  <span className="text-xs text-primary/70">
                    مقارنة باقة Full مقابل Mini
                  </span>
                </div>

                <div className="space-y-2">
                  {(formData.comparisonFeatures || []).map((cf, index) => (
                    <div key={index} className="p-3 bg-white border border-gray-300 rounded text-sm space-y-3">
                      {editingComparisonIndex === index && editingComparisonFeature ? (
                        <div className="space-y-3 bg-white/70 p-3 rounded border border-gray-200">
                          {/* English Fields */}
                          <div className="space-y-1">
                            <span className="text-[11px] font-semibold text-primary uppercase tracking-wide">English</span>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1">Feature (EN) *</label>
                                <input
                                  type="text"
                                  value={editingComparisonFeature.feature}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? { ...prev, feature: e.target.value } : prev)}
                                  className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1">Full Value (EN) *</label>
                                <input
                                  type="text"
                                  value={editingComparisonFeature.fullValue}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? { ...prev, fullValue: e.target.value } : prev)}
                                  className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1">Mini Value (EN) *</label>
                                <input
                                  type="text"
                                  value={editingComparisonFeature.miniValue}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? { ...prev, miniValue: e.target.value } : prev)}
                                  className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                                />
                              </div>
                            </div>
                          </div>

                          {/* Arabic Fields */}
                          <div className="space-y-1 pt-1 border-t border-amber-200">
                            <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wide">العربية (Arabic)</span>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1 text-right">الميزة بالعربية</label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={editingComparisonFeature.translations?.ar?.feature || ""}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? {
                                    ...prev,
                                    translations: {
                                      ...prev.translations,
                                      ar: {
                                        ...prev.translations?.ar,
                                        feature: e.target.value,
                                      },
                                    },
                                  } : prev)}
                                  placeholder="اسم الميزة بالعربية"
                                  className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1 text-right">القيمة للكاملة (عربي)</label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={editingComparisonFeature.translations?.ar?.fullValue || ""}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? {
                                    ...prev,
                                    translations: {
                                      ...prev.translations,
                                      ar: {
                                        ...prev.translations?.ar,
                                        fullValue: e.target.value,
                                      },
                                    },
                                  } : prev)}
                                  placeholder="✓ أو 12 قائمة تشغيل"
                                  className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-primary mb-1 text-right">القيمة للمصغرة (عربي)</label>
                                <input
                                  type="text"
                                  dir="rtl"
                                  value={editingComparisonFeature.translations?.ar?.miniValue || ""}
                                  onChange={(e) => setEditingComparisonFeature(prev => prev ? {
                                    ...prev,
                                    translations: {
                                      ...prev.translations,
                                      ar: {
                                        ...prev.translations?.ar,
                                        miniValue: e.target.value,
                                      },
                                    },
                                  } : prev)}
                                  placeholder="— أو قائمة واحدة"
                                  className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="flex gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => saveEditComparisonFeature(index)}
                              className="px-3 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={cancelEditComparisonFeature}
                              className="px-3 py-1 bg-gray-500 text-white rounded text-xs hover:bg-gray-600"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1 space-y-1.5">
                            <div className="flex items-baseline flex-wrap gap-2">
                              <span className="font-semibold text-primary">EN:</span>
                              <span className="text-gray-800 font-medium">{cf.feature}</span>
                              <span className="text-xs text-gray-500">
                                (Full: <span className="font-semibold text-primary">{cf.fullValue}</span> | Mini: <span className="font-semibold text-primary">{cf.miniValue}</span>)
                              </span>
                            </div>
                            {cf.translations?.ar?.feature ? (
                              <div dir="rtl" className="text-right text-amber-900 bg-amber-50/70 px-2.5 py-1 rounded border border-amber-200 text-xs flex items-baseline flex-wrap gap-2 justify-start">
                                <span className="font-bold text-amber-800">عربي:</span>
                                <span className="font-medium">{cf.translations.ar.feature}</span>
                                <span className="text-gray-500 text-[11px]">
                                  (الكاملة: <span className="font-semibold">{cf.translations.ar.fullValue || cf.fullValue}</span> | المصغرة: <span className="font-semibold">{cf.translations.ar.miniValue || cf.miniValue}</span>)
                                </span>
                              </div>
                            ) : (
                              <div className="text-[11px] text-amber-700 italic">
                                ⚠️ لا يوجد ترجمة عربية لهذه الميزة
                              </div>
                            )}
                          </div>
                          <div className="flex gap-2 shrink-0 pt-0.5">
                            <button
                              type="button"
                              onClick={() => startEditComparisonFeature(index, cf)}
                              className="p-1 text-blue-500 hover:text-blue-700 text-xs"
                              title="Edit"
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              onClick={() => removeComparisonFeature(index)}
                              className="p-1 text-red-500 hover:text-red-700 text-xs"
                              title="Remove"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Add New Comparison Feature Box */}
                <div className="p-3 bg-white/60 border border-gray-200 rounded-lg space-y-3">
                  <span className="block text-xs font-bold text-primary uppercase tracking-wide">
                    Add Comparison Feature / إضافة ميزة مقارنة
                  </span>

                  {/* English Inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-primary mb-0.5">Feature (EN) *</label>
                      <input
                        type="text"
                        placeholder="e.g. Video Guides"
                        value={newComparisonFeature.feature}
                        onChange={(e) => setNewComparisonFeature(prev => ({ ...prev, feature: e.target.value }))}
                        className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-primary mb-0.5">Full Value (EN) *</label>
                      <input
                        type="text"
                        placeholder="e.g. 12 playlists or ✓"
                        value={newComparisonFeature.fullValue}
                        onChange={(e) => setNewComparisonFeature(prev => ({ ...prev, fullValue: e.target.value }))}
                        className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-primary mb-0.5">Mini Value (EN) *</label>
                      <input
                        type="text"
                        placeholder="e.g. 1 playlist or —"
                        value={newComparisonFeature.miniValue}
                        onChange={(e) => setNewComparisonFeature(prev => ({ ...prev, miniValue: e.target.value }))}
                        className="w-full px-2 py-1 border border-gray-300 bg-white rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight"
                      />
                    </div>
                  </div>

                  {/* Arabic Inputs */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1 border-t border-amber-200">
                    <div>
                      <label className="block text-[11px] font-medium text-primary mb-0.5 text-right">الميزة (عربي)</label>
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="مثال: فيديوهات إرشادية"
                        value={newComparisonFeature.translations?.ar?.feature || ""}
                        onChange={(e) => setNewComparisonFeature(prev => ({
                          ...prev,
                          translations: {
                            ...prev.translations,
                            ar: {
                              ...prev.translations?.ar,
                              feature: e.target.value,
                            },
                          },
                        }))}
                        className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-primary mb-0.5 text-right">قيمة الكاملة (عربي)</label>
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="مثال: 12 قائمة تشغيل أو ✓"
                        value={newComparisonFeature.translations?.ar?.fullValue || ""}
                        onChange={(e) => setNewComparisonFeature(prev => ({
                          ...prev,
                          translations: {
                            ...prev.translations,
                            ar: {
                              ...prev.translations?.ar,
                              fullValue: e.target.value,
                            },
                          },
                        }))}
                        className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                      />
                    </div>
                    <div className="flex gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-medium text-primary mb-0.5 text-right">قيمة المصغرة (عربي)</label>
                        <input
                          type="text"
                          dir="rtl"
                          placeholder="مثال: قائمة واحدة أو —"
                          value={newComparisonFeature.translations?.ar?.miniValue || ""}
                          onChange={(e) => setNewComparisonFeature(prev => ({
                            ...prev,
                            translations: {
                              ...prev.translations,
                              ar: {
                                ...prev.translations?.ar,
                                miniValue: e.target.value,
                              },
                            },
                          }))}
                          className="w-full px-2 py-1 border border-amber-300 bg-amber-50/40 rounded text-xs focus:outline-none focus:ring-2 focus:ring-primaryLight text-right"
                        />
                      </div>
                      <div className="self-end pb-0.5">
                        <button
                          type="button"
                          onClick={addComparisonFeature}
                          className="px-4 py-1.5 bg-primary text-white rounded text-xs hover:bg-secondary font-medium transition-colors"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ACCESS & CONTENT */}
          {activeTab === "access" && (
            <div className="space-y-5">
              {/* Playlists Selection */}
              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-primary">
                    Accessible Playlists
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="accessAllPlaylists"
                      checked={formData.accessAllPlaylists}
                      onChange={(e) => setFormData(prev => ({ ...prev, accessAllPlaylists: e.target.checked }))}
                      className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                    />
                    <label htmlFor="accessAllPlaylists" className="text-sm font-medium text-primary">
                      Access All Selected Playlists
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-primary/60 mb-2">Select the playlists included in this package:</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-gray-200 rounded bg-gray-50">
                    {playlists.map((playlist) => (
                      <div key={playlist._id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`playlist-${playlist._id}`}
                          checked={formData.packagePlaylists.includes(playlist._id!)}
                          onChange={(e) => {
                            const id = playlist._id!;
                            setFormData(prev => ({
                              ...prev,
                              packagePlaylists: e.target.checked
                                ? [...prev.packagePlaylists, id]
                                : prev.packagePlaylists.filter(pId => pId !== id)
                            }));
                          }}
                          className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                        />
                        <label htmlFor={`playlist-${playlist._id}`} className="text-xs text-primary truncate">
                          {playlist.title}
                          {playlist.category && (
                            <span className="ml-1 text-[10px] text-gray-400">
                              ({playlist.category})
                            </span>
                          )}
                        </label>
                      </div>
                    ))}
                    {playlists.length === 0 && (
                      <p className="text-xs text-primary/40 col-span-2 text-center py-2">No playlists found.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Inspos Selection */}
              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-primary">
                    Accessible Inspos
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="accessAllInspos"
                      checked={formData.accessAllInspos}
                      onChange={(e) => setFormData(prev => ({ ...prev, accessAllInspos: e.target.checked }))}
                      className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                    />
                    <label htmlFor="accessAllInspos" className="text-sm font-medium text-primary">
                      Access All Selected Inspos
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-primary/60 mb-2">Select the inspos included in this package:</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-gray-200 rounded bg-gray-50">
                    {inspos.map((inspo) => (
                      <div key={inspo._id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`inspo-${inspo._id}`}
                          checked={formData.packageInspos.includes(inspo._id!)}
                          onChange={(e) => {
                            const id = inspo._id!;
                            setFormData(prev => ({
                              ...prev,
                              packageInspos: e.target.checked
                                ? [...prev.packageInspos, id]
                                : prev.packageInspos.filter(iId => iId !== id)
                            }));
                          }}
                          className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                        />
                        <label htmlFor={`inspo-${inspo._id}`} className="text-xs text-primary truncate">
                          {inspo.title}
                        </label>
                      </div>
                    ))}
                    {inspos.length === 0 && (
                      <p className="text-xs text-primary/40 col-span-2 text-center py-2">No inspos found.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Partners Selection */}
              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-medium text-primary">
                    Accessible Partners
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="accessAllPartners"
                      checked={formData.accessAllPartners}
                      onChange={(e) => setFormData(prev => ({ ...prev, accessAllPartners: e.target.checked }))}
                      className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                    />
                    <label htmlFor="accessAllPartners" className="text-sm font-medium text-primary">
                      Access All Selected Partners
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-primary/60 mb-2">Select the partners included in this package:</p>
                  {(() => {
                    const existingIds = new Set(partners.map((p) => String(p._id)));
                    const selectedIds = (formData.packagePartners || []).map((id: any) => String(id));
                    const validSelected = selectedIds.filter((id) => existingIds.has(id));
                    const staleIds = selectedIds.filter((id) => !existingIds.has(id));
                    return (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-gray-600">
                            <strong className="text-gray-900">{validSelected.length}</strong> of{" "}
                            <strong className="text-gray-900">{partners.length}</strong> partners selected
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  packagePartners: partners.map((p) => String(p._id)),
                                }))
                              }
                              className="rounded border border-gray-300 bg-white px-2 py-0.5 font-medium text-gray-700 hover:bg-gray-100"
                            >
                              Select all
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({ ...prev, packagePartners: [] }))
                              }
                              className="rounded border border-gray-300 bg-white px-2 py-0.5 font-medium text-gray-700 hover:bg-gray-100"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        {partners.length > 0 && staleIds.length > 0 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                            <span>
                              <strong>{staleIds.length}</strong> saved partner ID(s) no longer exist
                              (deleted or re-created partners). They count toward the package total but
                              don&apos;t match any current partner.
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  packagePartners: (prev.packagePartners || []).filter((id: any) =>
                                    existingIds.has(String(id))
                                  ),
                                }))
                              }
                              className="rounded bg-amber-600 px-2 py-0.5 font-semibold text-white hover:bg-amber-700"
                            >
                              Remove missing
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-gray-200 rounded bg-gray-50">
                    {partners.map((partner) => (
                      <div key={partner._id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`partner-${partner._id}`}
                          checked={(formData.packagePartners || []).some((pId: any) => String(pId) === String(partner._id))}
                          onChange={(e) => {
                            const id = String(partner._id!);
                            setFormData(prev => ({
                              ...prev,
                              packagePartners: e.target.checked
                                ? [...prev.packagePartners.filter((pId: any) => String(pId) !== id), id]
                                : prev.packagePartners.filter((pId: any) => String(pId) !== id)
                            }));
                          }}
                          className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                        />
                        <label htmlFor={`partner-${partner._id}`} className="text-xs text-primary truncate">
                          {partner.brand}
                          {partner.category && (
                            <span className="ml-1 text-[10px] text-gray-400">
                              ({partner.category})
                            </span>
                          )}
                        </label>
                      </div>
                    ))}
                    {partners.length === 0 && (
                      <p className="text-xs text-primary/40 col-span-2 text-center py-2">No partners found.</p>
                    )}
                  </div>
                </div>
              </div>

              {/* Products Selection */}
              <div className="border border-gray-200 rounded-lg p-4 space-y-4">
                <label className="block text-sm font-medium text-primary mb-1">
                  Package Products (Make it full order)
                </label>

                <div className="space-y-2">
                  <p className="text-xs text-primary/60 mb-2">Select the products appears in addition to this package (make it a full order):</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto p-2 border border-gray-200 rounded bg-gray-50">
                    {products.map((product) => (
                      <div key={product._id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`product-${product._id}`}
                          checked={(formData.packageProducts || []).includes(product._id!)}
                          onChange={(e) => {
                            const id = product._id!;
                            setFormData(prev => ({
                              ...prev,
                              packageProducts: e.target.checked
                                ? [...(prev.packageProducts || []), id]
                                : (prev.packageProducts || []).filter(pId => pId !== id)
                            }));
                          }}
                          className="rounded border-gray-300 text-primary focus:ring-primaryLight"
                        />
                        <label htmlFor={`product-${product._id}`} className="text-xs text-primary truncate">
                          {product.title}
                        </label>
                      </div>
                    ))}
                    {products.length === 0 && (
                      <p className="text-xs text-primary/40 col-span-2 text-center py-2">No products found.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: LINKED PRODUCTS */}
          {activeTab === "inventory" && (
            <div className="space-y-5">
              {/* Inventory Components (Consumed on Package Purchase) */}
              <div className="border border-gray-200 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-sm font-medium text-primary">
                      Linked Products (Deducted on Purchase)
                    </label>
                    <p className="text-xs text-primary/60">
                      Link products included with this package (e.g. Planner). They will be automatically deducted when this package is purchased.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const first = products[0];
                      const firstVar = first?.variations?.[0];
                      const firstAttr = firstVar?.attributes?.[0];
                      const autoMap = first?._id ? guessEditionMap(first._id) : [];
                      setFormData((prev) => ({
                        ...prev,
                        inventoryComponents: [
                          ...(prev.inventoryComponents || []),
                          {
                            productId: first?._id || "",
                            variantName: firstVar?.name || "",
                            attributeName: firstAttr?.name || "",
                            quantity: 1,
                            edition: "all",
                            onlyWhenGift: false,
                            outletMode: "all",
                            onlyOnProcess: ["new"],
                            variantSource: autoMap.length > 0 ? "edition" : "fixed",
                            optionMap: autoMap,
                          },
                        ],
                      }));
                    }}
                    className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                  >
                    + Add Product
                  </button>
                </div>

                {(formData.inventoryComponents || []).length === 0 ? (
                  <p className="text-xs text-primary/50 py-2">
                    No inventory components configured yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(formData.inventoryComponents || []).map((comp, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-1 md:grid-cols-12 gap-2 items-end rounded border border-gray-200 bg-gray-50 p-2.5"
                      >
                        <div className="md:col-span-5">
                          <label className="block text-[11px] font-medium text-primary">
                            {comp.variantSource === "edition" ? "Product" : "Product / Option"}
                          </label>
                          {comp.variantSource === "edition" ? (
                            <select
                              value={comp.productId}
                              onChange={(e) => {
                                const pid = e.target.value;
                                const versions = getProductVersions(pid);
                                const autoMap = guessEditionMap(pid);
                                updateComponent(idx, {
                                  productId: pid,
                                  variantName: versions[0]?.variantName || "",
                                  attributeName: versions[0]?.attributeName || "",
                                  variantSource: versions.length > 1 ? "edition" : "fixed",
                                  optionMap: versions.length > 1 ? autoMap : [],
                                  edition: "all",
                                });
                              }}
                              className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs text-primary"
                            >
                              <option value="">Select product...</option>
                              {products.map((p) => {
                                const versions = getProductVersions(p._id);
                                const total = versions.reduce((s, v) => s + v.stock, 0);
                                return (
                                  <option key={p._id} value={p._id}>
                                    {p.title} ({versions.length} {versions.length === 1 ? "version" : "versions"}) — Total Stock: {total}
                                  </option>
                                );
                              })}
                            </select>
                          ) : (
                            <select
                              value={`${comp.productId}::${comp.variantName || ""}::${comp.attributeName || ""}`}
                              onChange={(e) => {
                                const [pid, vName, aName] = e.target.value.split("::");
                                const switchedProduct = pid !== comp.productId;
                                const versions = switchedProduct ? getProductVersions(pid) : [];
                                const autoMap = switchedProduct ? guessEditionMap(pid) : [];
                                updateComponent(idx, {
                                  productId: pid,
                                  variantName: vName,
                                  attributeName: aName,
                                  // When switching to a product that has AR/EN versions, default to following the edition
                                  ...(switchedProduct && versions.length > 1 && autoMap.length > 0
                                    ? { variantSource: "edition", optionMap: autoMap, edition: "all" }
                                    : {}),
                                });
                              }}
                              className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs text-primary"
                            >
                              <option value="::::">Select product...</option>
                              {products.flatMap((p) =>
                                (p.variations || []).flatMap((v) =>
                                  (v.attributes || []).map((a) => (
                                    <option
                                      key={`${p._id}::${v.name}::${a.name}`}
                                      value={`${p._id}::${v.name || ""}::${a.name}`}
                                    >
                                      {p.title} ({v.name ? `${v.name} / ` : ""}
                                      {a.name}) [{p.showInShop === false ? "Hidden" : "In Shop"}] — Stock: {a.stock}
                                    </option>
                                  ))
                                )
                              )}
                            </select>
                          )}
                        </div>

                        <div className="md:col-span-1">
                          <label className="block text-[11px] font-medium text-primary">
                            Qty
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={comp.quantity || 1}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                inventoryComponents: (prev.inventoryComponents || []).map(
                                  (item, i) =>
                                    i === idx
                                      ? {
                                        ...item,
                                        quantity: Math.max(1, Number(e.target.value) || 1),
                                      }
                                      : item
                                ),
                              }))
                            }
                            className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs text-primary"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="block text-[11px] font-medium text-primary">
                            Edition
                          </label>
                          <select
                            value={comp.variantSource === "edition" ? "all" : comp.edition || "all"}
                            disabled={comp.variantSource === "edition"}
                            title={
                              comp.variantSource === "edition"
                                ? "Not needed: this product follows the customer's AR/EN edition"
                                : ""
                            }
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                inventoryComponents: (prev.inventoryComponents || []).map(
                                  (item, i) =>
                                    i === idx
                                      ? {
                                        ...item,
                                        edition: e.target.value as "all" | "ar" | "en",
                                      }
                                      : item
                                ),
                              }))
                            }
                            className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs text-primary"
                          >
                            <option value="all">All</option>
                            <option value="ar">Arabic (ar)</option>
                            <option value="en">English (en)</option>
                          </select>
                        </div>

                        <div className="md:col-span-1">
                          <label className="block text-[11px] font-medium text-primary">
                            Outlet
                          </label>
                          <select
                            value={comp.outletMode || "all"}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                inventoryComponents: (prev.inventoryComponents || []).map(
                                  (item, i) =>
                                    i === idx
                                      ? {
                                        ...item,
                                        outletMode: e.target.value as
                                          | "all"
                                          | "outlet_only"
                                          | "standard_only",
                                      }
                                      : item
                                ),
                              }))
                            }
                            className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1 text-xs text-primary"
                          >
                            <option value="all">All</option>
                            <option value="standard_only">Standard</option>
                            <option value="outlet_only">Outlet</option>
                          </select>
                        </div>

                        <div className="md:col-span-2 flex items-center gap-1 pb-1">
                          <input
                            id={`pkg-gift-${idx}`}
                            type="checkbox"
                            checked={Boolean(comp.onlyWhenGift)}
                            onChange={(e) =>
                              setFormData((prev) => ({
                                ...prev,
                                inventoryComponents: (prev.inventoryComponents || []).map(
                                  (item, i) =>
                                    i === idx
                                      ? { ...item, onlyWhenGift: e.target.checked }
                                      : item
                                ),
                              }))
                            }
                          />
                          <label
                            htmlFor={`pkg-gift-${idx}`}
                            className="text-[11px] text-primary"
                          >
                            Gift Only
                          </label>
                        </div>

                        <div className="md:col-span-1 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                inventoryComponents: (prev.inventoryComponents || []).filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                          >
                            Remove
                          </button>
                        </div>

                        {/* Version deducted: fixed vs follow customer's AR/EN edition */}
                        {(() => {
                          const versions = getProductVersions(comp.productId);
                          const canMap = versions.length > 1;
                          const isMapped = comp.variantSource === "edition";
                          const mapFor = (val: "ar" | "en") =>
                            (comp.optionMap || []).find((m) => m.value === val);
                          const setMap = (val: "ar" | "en", key: string) => {
                            const [vName, aName] = key.split("::");
                            const others = (comp.optionMap || []).filter((m) => m.value !== val);
                            updateComponent(idx, {
                              optionMap: aName
                                ? [...others, { value: val, variantName: vName, attributeName: aName }]
                                : others,
                            });
                          };

                          return (
                            <div className="md:col-span-12 flex flex-wrap items-end gap-3 rounded-md border border-dashed border-gray-300 bg-white px-3 py-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-gray-600">
                                  Version deducted
                                </label>
                                <select
                                  value={isMapped ? "edition" : "fixed"}
                                  disabled={!canMap && !isMapped}
                                  onChange={(e) => {
                                    if (e.target.value === "fixed") {
                                      updateComponent(idx, { variantSource: "fixed" });
                                    } else {
                                      updateComponent(idx, {
                                        variantSource: "edition",
                                        edition: "all",
                                        optionMap:
                                          (comp.optionMap || []).length > 0
                                            ? comp.optionMap
                                            : guessEditionMap(comp.productId),
                                      });
                                    }
                                  }}
                                  className="mt-1 rounded border border-gray-300 bg-white px-2 py-1.5 text-xs disabled:bg-gray-100"
                                  title={!canMap ? "This product has only one version" : ""}
                                >
                                  <option value="fixed">Always the selected version</option>
                                  <option value="edition">Follow customer&apos;s edition (AR / EN)</option>
                                </select>
                              </div>

                              {isMapped &&
                                ([
                                  { val: "ar" as const, label: "Arabic order (ar) →" },
                                  { val: "en" as const, label: "English order (en) →" },
                                ]).map(({ val, label }) => {
                                  const m = mapFor(val);
                                  return (
                                    <div key={val}>
                                      <label className="block text-[11px] font-semibold text-gray-600">
                                        {label}
                                      </label>
                                      <select
                                        value={m ? `${m.variantName || ""}::${m.attributeName}` : ""}
                                        onChange={(e) => setMap(val, e.target.value)}
                                        className={`mt-1 rounded border px-2 py-1.5 text-xs ${m ? "border-gray-300 bg-white" : "border-amber-400 bg-amber-50"}`}
                                      >
                                        <option value="">Not mapped (uses fallback)</option>
                                        {versions.map((v) => (
                                          <option
                                            key={`${v.variantName}::${v.attributeName}`}
                                            value={`${v.variantName}::${v.attributeName}`}
                                          >
                                            {v.variantName ? `${v.variantName} / ` : ""}
                                            {v.attributeName} — Stock: {v.stock}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  );
                                })}

                              {!canMap && !isMapped && (
                                <span className="text-[11px] text-gray-400">
                                  Single-version product — always deducts the selected version.
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </form>

        {/* Sticky Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="package-modal-form"
            disabled={saving}
            className="rounded-lg bg-primary px-5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : packageItem
                ? "Update Package"
                : "Create Package"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PackageModal;
