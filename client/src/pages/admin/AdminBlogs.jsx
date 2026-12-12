"use client"

import { Fragment, useState, useEffect, useRef } from "react"
import { Link } from "react-router-dom"
import { useToast } from "../../context/ToastContext"
import AdminSidebar from "../../components/admin/AdminSidebar"
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  Calendar,
  User,
  Tag,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ExternalLink,
  X,
} from "lucide-react"
import axios from "axios"
import { getFullImageUrl } from "../../utils/imageUtils"

import config from "../../config/config"

const BLOGS_PER_PAGE = 10

const STATUS_LABELS = { draft: "Draft", published: "Published", archived: "Archived" }

const BULK_ACTIONS = [
  { value: "published", label: "Set to Published" },
  { value: "draft", label: "Set to Draft" },
  { value: "archived", label: "Set to Archived" },
  { value: "delete", label: "Delete" },
]

const quickLabelClass = "mb-1 block text-xs font-medium text-gray-600"
const quickInputClass =
  "w-full rounded-md border border-gray-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"

const idOf = (value) => (value && typeof value === "object" ? value._id || value.id || "" : value || "")

// "Are you sure?" before anything is deleted. Cancel holds the focus when it
// opens, so a stray Enter does not confirm, and Escape or a click outside closes
// it without deleting.
const ConfirmDeleteDialog = ({ target, working, onCancel, onConfirm }) => {
  const cancelRef = useRef(null)
  // Read through a ref so the effect below runs once per opening. Depending on
  // the callback itself would re-run it on every parent render and keep pulling
  // the focus back to Cancel.
  const onCancelRef = useRef(onCancel)
  onCancelRef.current = onCancel

  useEffect(() => {
    if (!target) return undefined
    cancelRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === "Escape") onCancelRef.current()
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [target])

  if (!target) return null

  const count = target.ids.length
  const noun = count === 1 ? "blog" : "blogs"
  const shownTitles = target.titles.slice(0, 5)
  const hiddenCount = target.titles.length - shownTitles.length

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !working) onCancel()
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        aria-describedby="confirm-delete-text"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="flex items-start gap-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100">
            <AlertTriangle className="h-5 w-5 text-red-600" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="confirm-delete-title" className="text-lg font-semibold text-gray-900">
              Are you sure?
            </h3>
            <p id="confirm-delete-text" className="mt-1 text-sm text-gray-600">
              {count === 1 ? "This blog" : `These ${count} blogs`} will be permanently deleted. This cannot be undone.
            </p>
            <ul className="mt-3 space-y-1 text-sm text-gray-800">
              {shownTitles.map((title, index) => (
                <li key={index} className="truncate">
                  • {title}
                </li>
              ))}
              {hiddenCount > 0 && <li className="text-gray-500">and {hiddenCount} more</li>}
            </ul>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={working}
            className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={working}
            className="inline-flex items-center gap-2 rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Trash2 size={16} />
            {working ? "Deleting..." : `Yes, delete ${count} ${noun}`}
          </button>
        </div>
      </div>
    </div>
  )
}

const AdminBlogs = () => {
  const { showToast } = useToast()
  const [blogs, setBlogs] = useState([])
  const [stats, setStats] = useState(null)
  const [categories, setCategories] = useState([])
  const [subCategories, setSubCategories] = useState([])
  const [topics, setTopics] = useState([])
  const [brands, setBrands] = useState([])
  const [loading, setLoading] = useState(true)
  const [tableLoading, setTableLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [currentPage, setCurrentPage] = useState(1)
  const [pagination, setPagination] = useState({
    current: 1,
    total: 1,
    hasNext: false,
    hasPrev: false,
    totalBlogs: 0,
  })
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkAction, setBulkAction] = useState("")
  const [bulkWorking, setBulkWorking] = useState(false)
  // { ids, titles } while the "Are you sure?" dialog is open
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [quickEditId, setQuickEditId] = useState(null)
  const [quickEditForm, setQuickEditForm] = useState(null)
  const [quickEditSaving, setQuickEditSaving] = useState(false)
  const selectAllRef = useRef(null)

  useEffect(() => {
    fetchReferenceData()
    fetchStats()
  }, [])

  useEffect(() => {
    // A new page or filter is a new list: the selection and any open quick edit
    // belong to rows that are no longer on screen.
    setSelectedIds([])
    closeQuickEdit()
    fetchBlogs()
  }, [currentPage, searchTerm, statusFilter, categoryFilter])

  const pageIds = blogs.map((blog) => blog._id || blog.id).filter(Boolean)
  const selectedOnPage = selectedIds.filter((id) => pageIds.includes(id))
  const allSelected = pageIds.length > 0 && selectedOnPage.length === pageIds.length

  // "Some but not all" has no attribute in React; it is set on the element.
  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedOnPage.length > 0 && !allSelected
    }
  })

  async function fetchReferenceData() {
    try {
      const token = localStorage.getItem("adminToken")
      if (!token) {
        showToast("Please login as admin first", "error")
        return
      }

      const headers = { Authorization: `Bearer ${token}` }

      const [categoriesRes, subCategoriesRes, topicsRes, brandsRes] = await Promise.allSettled([
        axios.get(`${config.API_URL}/api/blog-categories`, { headers }),
        axios.get(`${config.API_URL}/api/subcategories`, { headers }),
        axios.get(`${config.API_URL}/api/blog-topics`, { headers }),
        axios.get(`${config.API_URL}/api/blog-brands`, { headers }),
      ])

      // Process categories
      if (categoriesRes.status === "fulfilled") {
        const categoryData = categoriesRes.value.data

        let processedCategories = []
        if (Array.isArray(categoryData)) {
          processedCategories = categoryData
        } else if (categoryData && Array.isArray(categoryData.blogCategories)) {
          processedCategories = categoryData.blogCategories
        } else if (categoryData && categoryData.data && Array.isArray(categoryData.data)) {
          processedCategories = categoryData.data
        }

        setCategories(processedCategories)
      } else {
        console.error("Failed to fetch categories:", categoriesRes.reason)
        setCategories([])
      }

      // Process subcategories
      if (subCategoriesRes.status === "fulfilled") {
        const subCategoryData = subCategoriesRes.value.data

        let processedSubCategories = []
        if (Array.isArray(subCategoryData)) {
          processedSubCategories = subCategoryData
        } else if (subCategoryData && Array.isArray(subCategoryData.subCategories)) {
          processedSubCategories = subCategoryData.subCategories
        } else if (subCategoryData && subCategoryData.data && Array.isArray(subCategoryData.data)) {
          processedSubCategories = subCategoryData.data
        }

        setSubCategories(processedSubCategories)
      } else {
        console.error("Failed to fetch subcategories:", subCategoriesRes.reason)
        setSubCategories([])
      }

      // Process topics
      if (topicsRes.status === "fulfilled") {
        const topicData = topicsRes.value.data

        let processedTopics = []
        if (Array.isArray(topicData)) {
          processedTopics = topicData
        } else if (topicData && Array.isArray(topicData.topics)) {
          processedTopics = topicData.topics
        } else if (topicData && topicData.data && Array.isArray(topicData.data)) {
          processedTopics = topicData.data
        }

        setTopics(processedTopics)
      } else {
        console.error("Failed to fetch topics:", topicsRes.reason)
        setTopics([])
      }

      // Process brands
      if (brandsRes.status === "fulfilled") {
        const brandData = brandsRes.value.data

        let processedBrands = []
        if (Array.isArray(brandData)) {
          processedBrands = brandData
        } else if (brandData && Array.isArray(brandData.blogBrands)) {
          processedBrands = brandData.blogBrands
        } else if (brandData && brandData.data && Array.isArray(brandData.data)) {
          processedBrands = brandData.data
        }

        setBrands(processedBrands)
      } else {
        console.error("Failed to fetch brands:", brandsRes.reason)
        setBrands([])
      }
    } catch (error) {
      console.error("Error fetching reference data:", error)
      showToast("Failed to fetch blog filters", "error")
    } finally {
      setLoading(false)
    }
  }

  async function fetchStats() {
    try {
      const token = localStorage.getItem("adminToken")
      if (!token) {
        return
      }

      const { data } = await axios.get(`${config.API_URL}/api/blog-dashboard/stats`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      setStats(data)
    } catch (error) {
      console.error("Error fetching blog stats:", error)
    }
  }

  // `silent` refreshes the rows in place after an action, without swapping the
  // table for the loading spinner and losing the admin's place in the list.
  async function fetchBlogs({ silent = false } = {}) {
    try {
      const token = localStorage.getItem("adminToken")
      if (!token) {
        showToast("Please login as admin first", "error")
        return
      }

      if (!silent) setTableLoading(true)

      const { data } = await axios.get(`${config.API_URL}/api/blogs`, {
        headers: { Authorization: `Bearer ${token}` },
        params: {
          page: currentPage,
          limit: BLOGS_PER_PAGE,
          search: searchTerm || undefined,
          status: statusFilter,
          category: categoryFilter,
          sort: "-createdAt",
        },
      })

      const processedBlogs = Array.isArray(data)
        ? data
        : Array.isArray(data?.blogs)
          ? data.blogs
          : Array.isArray(data?.data)
            ? data.data
            : []

      setBlogs(processedBlogs)
      // Keep only the ticks whose rows are still listed.
      const listedIds = processedBlogs.map((blog) => blog._id || blog.id)
      setSelectedIds((prev) => prev.filter((id) => listedIds.includes(id)))
      setPagination(
        data?.pagination || {
          current: 1,
          total: 1,
          hasNext: false,
          hasPrev: false,
          totalBlogs: processedBlogs.length,
        },
      )
    } catch (error) {
      console.error("Error fetching blogs:", error)
      setBlogs([])
      setPagination({
        current: 1,
        total: 1,
        hasNext: false,
        hasPrev: false,
        totalBlogs: 0,
      })
      showToast("Failed to fetch blogs", "error")
    } finally {
      setTableLoading(false)
    }
  }

  // Updated helper functions to work with populated data
  const getCategoryName = (category) => {
    if (!category) return "Not Set"

    // If category is already populated (object with name)
    if (typeof category === "object" && category.name) {
      return category.name
    }

    // If category is just an ID, try to find it in categories array
    if (typeof category === "string") {
      const foundCategory = categories.find(
        (cat) => cat._id === category || cat.id === category || String(cat._id) === String(category),
      )
      return foundCategory ? foundCategory.name : "Not Found"
    }

    return "Not Set"
  }

  // Helper function to get the deepest selected category level
  const getDeepestCategory = (blog) => {
    // Check blog-specific category first
    if (blog.blogCategory) return blog.blogCategory
    // Fall back to old multi-level category system
    if (blog.subCategory4) return blog.subCategory4
    if (blog.subCategory3) return blog.subCategory3
    if (blog.subCategory2) return blog.subCategory2
    if (blog.subCategory1) return blog.subCategory1
    return blog.mainCategory
  }

  const getSubCategoryName = (subCategory) => {
    if (!subCategory) return "Not Set"

    // If subCategory is already populated (object with name)
    if (typeof subCategory === "object" && subCategory.name) {
      return subCategory.name
    }

    // If subCategory is just an ID, try to find it in subCategories array
    if (typeof subCategory === "string") {
      const foundSubCategory = subCategories.find(
        (subCat) =>
          subCat._id === subCategory || subCat.id === subCategory || String(subCat._id) === String(subCategory),
      )
      return foundSubCategory ? foundSubCategory.name : "Not Found"
    }

    return "Not Set"
  }

  const getTopicName = (topic) => {
    if (!topic) return "Not Set"

    // If topic is already populated (object with name)
    if (typeof topic === "object" && topic.name) {
      return topic.name
    }

    // If topic is just an ID, try to find it in topics array
    if (typeof topic === "string") {
      const foundTopic = topics.find((t) => t._id === topic || t.id === topic || String(t._id) === String(topic))
      return foundTopic ? foundTopic.name : "Not Found"
    }

    return "Not Set"
  }

  const getBrandName = (brand) => {
    if (!brand) return "Not Set"

    // If brand is already populated (object with name)
    if (typeof brand === "object" && brand.name) {
      return brand.name
    }

    // If brand is just an ID, try to find it in brands array
    if (typeof brand === "string") {
      const foundBrand = brands.find((b) => b._id === brand || b.id === brand || String(b._id) === String(brand))
      return foundBrand ? foundBrand.name : "Not Found"
    }

    return "Not Set"
  }

  const authHeaders = () => ({ Authorization: `Bearer ${localStorage.getItem("adminToken")}` })

  const titleOf = (blog) => blog?.title || blog?.blogName || "Untitled blog"

  // Deleting always goes through the "Are you sure?" dialog, one blog or many.
  const requestDelete = (ids) => {
    const targets = blogs.filter((blog) => ids.includes(blog._id || blog.id))
    if (targets.length === 0) return
    setDeleteTarget({
      ids: targets.map((blog) => blog._id || blog.id),
      titles: targets.map(titleOf),
    })
  }

  const cancelDelete = () => {
    if (!deleting) setDeleteTarget(null)
  }

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return
    const { ids } = deleteTarget

    try {
      setDeleting(true)

      let deletedCount = ids.length
      if (ids.length === 1) {
        await axios.delete(`${config.API_URL}/api/blogs/${ids[0]}`, { headers: authHeaders() })
      } else {
        const { data } = await axios.post(
          `${config.API_URL}/api/blogs/bulk-delete`,
          { ids },
          { headers: authHeaders() },
        )
        deletedCount = data?.deleted ?? ids.length
      }

      showToast(
        deletedCount === 1 ? "Blog deleted successfully!" : `${deletedCount} blogs deleted successfully!`,
        "success",
      )
      setDeleteTarget(null)
      setBulkAction("")
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)))
      if (ids.includes(quickEditId)) closeQuickEdit()

      // Deleting everything on the last page leaves that page empty: step back.
      const pageEmptied = ids.length >= blogs.length && currentPage > 1
      if (pageEmptied) {
        setCurrentPage((prev) => prev - 1)
      } else {
        fetchBlogs({ silent: true })
      }
      fetchStats()
    } catch (error) {
      console.error("Error deleting blogs:", error)
      showToast(error.response?.data?.message || "Failed to delete", "error")
    } finally {
      setDeleting(false)
    }
  }

  const handleStatusChange = async (id, newStatus) => {
    try {
      await axios.patch(
        `${config.API_URL}/api/blogs/${id}/status`,
        { status: newStatus },
        { headers: authHeaders() },
      )
      showToast("Blog status updated successfully!", "success")
      fetchBlogs({ silent: true })
      fetchStats()
    } catch (error) {
      console.error("Error updating blog status:", error)
      showToast("Failed to update blog status", "error")
    }
  }

  const toggleSelected = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? [] : pageIds)
  }

  const applyBulkAction = async () => {
    if (!bulkAction || selectedOnPage.length === 0 || bulkWorking) return

    if (bulkAction === "delete") {
      requestDelete(selectedOnPage)
      return
    }

    try {
      setBulkWorking(true)
      const { data } = await axios.post(
        `${config.API_URL}/api/blogs/bulk-status`,
        { ids: selectedOnPage, status: bulkAction },
        { headers: authHeaders() },
      )

      const updated = data?.updated ?? selectedOnPage.length
      const label = STATUS_LABELS[bulkAction]
      showToast(
        updated === 0
          ? `Already ${label}: nothing to change`
          : `${updated} ${updated === 1 ? "blog" : "blogs"} set to ${label}`,
        "success",
      )
      setSelectedIds([])
      setBulkAction("")
      fetchBlogs({ silent: true })
      fetchStats()
    } catch (error) {
      console.error("Error applying bulk action:", error)
      showToast(error.response?.data?.message || "Failed to apply bulk action", "error")
    } finally {
      setBulkWorking(false)
    }
  }

  const openQuickEdit = (blog) => {
    setQuickEditId(blog._id || blog.id)
    setQuickEditForm({
      title: blog.title || "",
      slug: blog.slug || "",
      status: blog.status || "draft",
      blogCategory: idOf(blog.blogCategory),
      topic: idOf(blog.topic),
      brand: idOf(blog.brand),
      postedBy: blog.postedBy || "",
      readMinutes: blog.readMinutes || 5,
      tags: Array.isArray(blog.tags) ? blog.tags.join(", ") : blog.tags || "",
      featured: Boolean(blog.featured),
      trending: Boolean(blog.trending),
    })
  }

  function closeQuickEdit() {
    setQuickEditId(null)
    setQuickEditForm(null)
  }

  const setQuickEditField = (field, value) => {
    setQuickEditForm((prev) => (prev ? { ...prev, [field]: value } : prev))
  }

  const saveQuickEdit = async () => {
    if (!quickEditId || !quickEditForm || quickEditSaving) return

    const title = quickEditForm.title.trim()
    const slug = quickEditForm.slug.trim().replace(/^\/+|\/+$/g, "")
    const postedBy = quickEditForm.postedBy.trim()

    const problems = []
    if (!title) problems.push("Title is required")
    if (!slug) problems.push("Slug is required")
    if (!quickEditForm.blogCategory) problems.push("Blog Category is required")
    if (!postedBy) problems.push("Posted By is required")
    if (problems.length > 0) {
      showToast(problems.join(", "), "error")
      return
    }

    try {
      setQuickEditSaving(true)
      const { data } = await axios.patch(
        `${config.API_URL}/api/blogs/${quickEditId}/quick-edit`,
        {
          title,
          slug,
          status: quickEditForm.status,
          blogCategory: quickEditForm.blogCategory,
          topic: quickEditForm.topic || null,
          brand: quickEditForm.brand || null,
          postedBy,
          readMinutes: Math.max(1, Number(quickEditForm.readMinutes) || 1),
          tags: quickEditForm.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
          featured: quickEditForm.featured,
          trending: quickEditForm.trending,
        },
        { headers: authHeaders() },
      )

      // Show the saved row straight away, then reconcile with the server (the
      // blog may no longer match the current status or category filter).
      if (data && (data._id || data.id)) {
        setBlogs((prev) => prev.map((blog) => ((blog._id || blog.id) === quickEditId ? data : blog)))
      }
      showToast("Blog updated successfully!", "success")
      closeQuickEdit()
      fetchBlogs({ silent: true })
      fetchStats()
    } catch (error) {
      console.error("Error saving quick edit:", error)
      showToast(error.response?.data?.message || "Failed to update blog", "error")
    } finally {
      setQuickEditSaving(false)
    }
  }

  // Enter saves and Escape cancels, as in the WordPress quick edit row.
  const handleQuickEditKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault()
      closeQuickEdit()
    } else if (event.key === "Enter" && event.target.tagName === "INPUT" && event.target.type !== "checkbox") {
      event.preventDefault()
      saveQuickEdit()
    }
  }

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const totalPages = pagination.total || 1
  const totalBlogsCount = pagination.totalBlogs || 0
  const pageStart = totalBlogsCount === 0 ? 0 : (currentPage - 1) * BLOGS_PER_PAGE + 1
  const pageEnd = Math.min(currentPage * BLOGS_PER_PAGE, totalBlogsCount)

  const handleSearchChange = (value) => {
    setCurrentPage(1)
    setSearchTerm(value)
  }

  const handleStatusFilterChange = (value) => {
    setCurrentPage(1)
    setStatusFilter(value)
  }

  const handleCategoryFilterChange = (value) => {
    setCurrentPage(1)
    setCategoryFilter(value)
  }

  if (loading) {
    return (
      <div className="flex h-screen bg-gray-100">
        <AdminSidebar />
        <div className="flex-1 ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading blogs...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-gray-100">
      <AdminSidebar />
      <div className="flex-1 ml-64 overflow-auto">
        <div className="p-4 sm:p-6 lg:p-8">
          {/* Header */}
          <div className="mb-8 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-bold text-gray-900">Blogs</h1>
                <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-blue-700">
                  {stats?.overview?.totalBlogs || totalBlogsCount} total posts
                </span>
              </div>
              <p className="mt-2 text-gray-600">Manage your blog posts and content</p>
            </div>
            <Link
              to="/admin/blogs/add"
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-white transition-colors hover:bg-blue-700 sm:w-auto"
            >
              <Plus size={20} />
              Add New Blog
            </Link>
          </div>

          {/* Stats Cards */}
          <div className="mb-8 grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
            <div className="bg-white p-6 rounded-lg shadow-sm border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Blogs</p>
                  <p className="text-3xl font-bold text-gray-900">{stats?.overview?.totalBlogs || totalBlogsCount}</p>
                </div>
                <div className="p-3 bg-blue-100 rounded-full">
                  <Tag className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Published</p>
                  <p className="text-3xl font-bold text-green-600">
                    {stats?.overview?.publishedBlogs || 0}
                  </p>
                </div>
                <div className="p-3 bg-green-100 rounded-full">
                  <Eye className="w-6 h-6 text-green-600" />
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Drafts</p>
                  <p className="text-3xl font-bold text-yellow-600">
                    {stats?.overview?.draftBlogs || 0}
                  </p>
                </div>
                <div className="p-3 bg-yellow-100 rounded-full">
                  <Edit className="w-6 h-6 text-yellow-600" />
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-sm border">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Views</p>
                  <p className="text-3xl font-bold text-purple-600">
                    {stats?.overview?.totalViews || 0}
                  </p>
                </div>
                <div className="p-3 bg-purple-100 rounded-full">
                  <Eye className="w-6 h-6 text-purple-600" />
                </div>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-6">
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_220px_220px]">
              <div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
                  <input
                    type="text"
                    placeholder="Search blogs..."
                    value={searchTerm}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
              <div>
                <select
                  value={statusFilter}
                  onChange={(e) => handleStatusFilterChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Status</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <select
                  value={categoryFilter}
                  onChange={(e) => handleCategoryFilterChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Categories</option>
                  {categories.map((category) => (
                    <option key={category._id || category.id} value={category._id || category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Blogs List */}
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            {tableLoading ? (
              <div className="flex items-center justify-center py-16">
                <div className="text-center">
                  <div className="mx-auto h-10 w-10 animate-spin rounded-full border-b-2 border-blue-600"></div>
                  <p className="mt-3 text-sm text-gray-500">Loading blogs...</p>
                </div>
              </div>
            ) : blogs.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-gray-400 mb-4">
                  <Tag size={48} className="mx-auto" />
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">No blogs found</h3>
                <p className="text-gray-600 mb-4">
                  {searchTerm ? "Try adjusting your search terms" : "Get started by creating your first blog post"}
                </p>
                <Link
                  to="/admin/blogs/add"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  <Plus size={16} />
                  Add First Blog
                </Link>
              </div>
            ) : (
              <>
              {/* Bulk actions */}
              <div className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-gray-50 px-4 py-3 sm:px-6">
                <select
                  value={bulkAction}
                  onChange={(e) => setBulkAction(e.target.value)}
                  aria-label="Bulk actions"
                  className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Bulk actions</option>
                  {BULK_ACTIONS.map((action) => (
                    <option key={action.value} value={action.value}>
                      {action.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={applyBulkAction}
                  disabled={!bulkAction || selectedOnPage.length === 0 || bulkWorking}
                  className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    bulkAction === "delete" ? "bg-red-600 hover:bg-red-700" : "bg-blue-600 hover:bg-blue-700"
                  }`}
                >
                  {bulkWorking ? "Applying..." : "Apply"}
                </button>
                <span className="text-sm text-gray-600" aria-live="polite">
                  {selectedOnPage.length === 0
                    ? "Tick blogs to change them together"
                    : `${selectedOnPage.length} selected`}
                </span>
                {selectedOnPage.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-sm font-medium text-blue-600 hover:text-blue-800"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="w-10 py-4 pl-4 pr-0 text-left sm:pl-6">
                        <input
                          ref={selectAllRef}
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleSelectAll}
                          aria-label="Select all blogs on this page"
                          className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Blog
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Category
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Author
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Visibility
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Stats
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {blogs.map((blog) => {
                      const blogId = blog._id || blog.id

                      if (!blogId) {
                        console.error("Blog missing ID:", blog)
                        return null
                      }

                      const isSelected = selectedIds.includes(blogId)
                      const isQuickEditing = quickEditId === blogId && quickEditForm

                      return (
                        <Fragment key={blogId}>
                        <tr className={isSelected ? "bg-blue-50" : "hover:bg-gray-50"}>
                          <td className="w-10 py-4 pl-4 pr-0 sm:pl-6">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelected(blogId)}
                              aria-label={`Select ${titleOf(blog)}`}
                              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            />
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex items-center">
                              {blog.mainImage && (
                                <img
                                  src={getFullImageUrl(blog.mainImage) || "/placeholder.svg"}
                                  alt={blog.title}
                                  className="h-12 w-12 rounded-lg object-cover mr-4"
                                />
                              )}
                              <div>
                                <div className="text-sm font-medium text-gray-900 line-clamp-1">
                                  {blog.title || blog.blogName}
                                </div>
                                <div className="text-sm text-gray-500">/{blog.slug}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-900">
                              {(() => {
                                const deepestCategory = getDeepestCategory(blog)
                                if (!deepestCategory) return "Not Set"
                                
                                // If it's blogCategory, show it directly
                                if (deepestCategory === blog.blogCategory) {
                                  return getCategoryName(blog.blogCategory)
                                }
                                
                                // If it's mainCategory (no subcategories selected)
                                if (deepestCategory === blog.mainCategory) {
                                  return getCategoryName(blog.mainCategory)
                                }
                                
                                // It's a subcategory
                                return getSubCategoryName(deepestCategory)
                              })()}
                            </div>
                            {blog.topic && (
                              <div className="text-xs text-gray-500">Topic: {getTopicName(blog.topic)}</div>
                            )}
                            {blog.brand && (
                              <div className="text-xs text-blue-500">Brand: {getBrandName(blog.brand)}</div>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center">
                              <User size={16} className="text-gray-400 mr-1" />
                              <span className="text-sm text-gray-900">{blog.postedBy || blog.author || "Mr FZ"}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                              <select
                              value={blog.status}
                              onChange={(e) => handleStatusChange(blogId, e.target.value)}
                              className={`text-xs font-semibold rounded-full px-2 py-1 border-0 ${
                                blog.status === "published"
                                  ? "bg-green-100 text-green-800"
                                  : blog.status === "draft"
                                    ? "bg-yellow-100 text-yellow-800"
                                    : "bg-gray-100 text-gray-800"
                              }`}
                            >
                              <option value="draft">Draft</option>
                              <option value="published">Published</option>
                              <option value="archived">Archived</option>
                            </select>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex flex-col gap-1">
                              {blog.featured && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800 w-fit">
                                  ⭐ Featured
                                </span>
                              )}
                              {blog.trending && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-orange-100 text-orange-800 w-fit">
                                  🔥 Trending
                                </span>
                              )}
                              {!blog.featured && !blog.trending && (
                                <span className="text-xs text-gray-400">—</span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            <div className="flex items-center gap-3">
                              <div className="flex items-center">
                                <Eye size={14} className="mr-1" />
                                {blog.views || 0}
                              </div>
                              <div>{blog.readMinutes || 5}min</div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center text-sm text-gray-500">
                              <Calendar size={14} className="mr-1" />
                              {formatDate(blog.createdAt)}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/admin/blogs/edit/${blogId}`}
                                className="text-blue-600 hover:text-blue-900 p-1 inline-flex items-center justify-center"
                                title="Edit Blog"
                              >
                                <Edit size={16} />
                              </Link>
                              <button
                                type="button"
                                onClick={() => (isQuickEditing ? closeQuickEdit() : openQuickEdit(blog))}
                                aria-expanded={Boolean(isQuickEditing)}
                                className={`rounded px-2 py-1 text-xs font-semibold transition-colors ${
                                  isQuickEditing
                                    ? "bg-blue-600 text-white"
                                    : "bg-blue-50 text-blue-700 hover:bg-blue-100"
                                }`}
                                title="Change the title, status, category and more without leaving this list"
                              >
                                Quick Edit
                              </button>
                              {blog.status === "published" && blog.slug && (
                                <a
                                  href={`/ae-en/blogs/${blog.slug}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-gray-500 hover:text-gray-800 p-1 inline-flex items-center justify-center"
                                  title="View on site"
                                >
                                  <ExternalLink size={16} />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => requestDelete([blogId])}
                                className="text-red-600 hover:text-red-900 p-1"
                                title="Delete Blog"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {isQuickEditing && (
                          <tr className="bg-blue-50/60">
                            <td colSpan={9} className="px-4 py-4 sm:px-6" onKeyDown={handleQuickEditKeyDown}>
                              <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-600">Quick Edit</h3>
                                <button
                                  type="button"
                                  onClick={closeQuickEdit}
                                  className="p-1 text-gray-400 hover:text-gray-700"
                                  aria-label="Close quick edit"
                                >
                                  <X size={16} />
                                </button>
                              </div>

                              <div className="grid grid-cols-1 gap-x-4 gap-y-3 md:grid-cols-2 xl:grid-cols-4">
                                <label className="block md:col-span-2">
                                  <span className={quickLabelClass}>Title</span>
                                  <input
                                    type="text"
                                    autoFocus
                                    value={quickEditForm.title}
                                    onChange={(e) => setQuickEditField("title", e.target.value)}
                                    className={quickInputClass}
                                  />
                                </label>
                                <label className="block md:col-span-2">
                                  <span className={quickLabelClass}>Slug</span>
                                  <input
                                    type="text"
                                    value={quickEditForm.slug}
                                    onChange={(e) => setQuickEditField("slug", e.target.value)}
                                    className={`${quickInputClass} font-mono`}
                                  />
                                </label>

                                <label className="block">
                                  <span className={quickLabelClass}>Status</span>
                                  <select
                                    value={quickEditForm.status}
                                    onChange={(e) => setQuickEditField("status", e.target.value)}
                                    className={quickInputClass}
                                  >
                                    <option value="draft">Draft</option>
                                    <option value="published">Published</option>
                                    <option value="archived">Archived</option>
                                  </select>
                                </label>
                                <label className="block">
                                  <span className={quickLabelClass}>Category</span>
                                  <select
                                    value={quickEditForm.blogCategory}
                                    onChange={(e) => setQuickEditField("blogCategory", e.target.value)}
                                    className={quickInputClass}
                                  >
                                    <option value="">Select Blog Category</option>
                                    {categories.map((category) => (
                                      <option key={category._id || category.id} value={category._id || category.id}>
                                        {category.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block">
                                  <span className={quickLabelClass}>Topic</span>
                                  <select
                                    value={quickEditForm.topic}
                                    onChange={(e) => setQuickEditField("topic", e.target.value)}
                                    className={quickInputClass}
                                  >
                                    <option value="">No topic</option>
                                    {topics.map((topic) => (
                                      <option key={topic._id || topic.id} value={topic._id || topic.id}>
                                        {topic.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                <label className="block">
                                  <span className={quickLabelClass}>Brand</span>
                                  <select
                                    value={quickEditForm.brand}
                                    onChange={(e) => setQuickEditField("brand", e.target.value)}
                                    className={quickInputClass}
                                  >
                                    <option value="">No brand</option>
                                    {brands.map((brand) => (
                                      <option key={brand._id || brand.id} value={brand._id || brand.id}>
                                        {brand.name}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label className="block">
                                  <span className={quickLabelClass}>Author</span>
                                  <input
                                    type="text"
                                    value={quickEditForm.postedBy}
                                    onChange={(e) => setQuickEditField("postedBy", e.target.value)}
                                    className={quickInputClass}
                                  />
                                </label>
                                <label className="block">
                                  <span className={quickLabelClass}>Read minutes</span>
                                  <input
                                    type="number"
                                    min="1"
                                    value={quickEditForm.readMinutes}
                                    onChange={(e) => setQuickEditField("readMinutes", e.target.value)}
                                    className={quickInputClass}
                                  />
                                </label>
                                <label className="block md:col-span-2">
                                  <span className={quickLabelClass}>Tags (comma separated)</span>
                                  <input
                                    type="text"
                                    value={quickEditForm.tags}
                                    onChange={(e) => setQuickEditField("tags", e.target.value)}
                                    className={quickInputClass}
                                  />
                                </label>
                              </div>

                              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                                <div className="flex flex-wrap items-center gap-5">
                                  <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                                    <input
                                      type="checkbox"
                                      checked={quickEditForm.featured}
                                      onChange={(e) => setQuickEditField("featured", e.target.checked)}
                                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    ⭐ Featured
                                  </label>
                                  <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
                                    <input
                                      type="checkbox"
                                      checked={quickEditForm.trending}
                                      onChange={(e) => setQuickEditField("trending", e.target.checked)}
                                      className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                    />
                                    🔥 Trending
                                  </label>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={closeQuickEdit}
                                    disabled={quickEditSaving}
                                    className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={saveQuickEdit}
                                    disabled={quickEditSaving}
                                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                                  >
                                    {quickEditSaving ? "Updating..." : "Update"}
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {!tableLoading && totalPages > 1 && (
              <div className="flex flex-col gap-4 border-t border-gray-200 bg-gray-50 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="text-sm text-gray-600">
                  Showing <span className="font-semibold text-gray-900">{pageStart}</span> to{" "}
                  <span className="font-semibold text-gray-900">{pageEnd}</span> of{" "}
                  <span className="font-semibold text-gray-900">{totalBlogsCount}</span> blogs
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                    disabled={currentPage === 1}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ChevronLeft size={16} />
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, index) => index + 1)
                    .filter((page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1)
                    .reduce((acc, page, index, pages) => {
                      if (index > 0 && page - pages[index - 1] > 1) {
                        acc.push(
                          <span key={`ellipsis-${page}`} className="px-2 text-sm text-gray-400">
                            ...
                          </span>,
                        )
                      }

                      acc.push(
                        <button
                          key={page}
                          onClick={() => setCurrentPage(page)}
                          className={`min-w-[40px] rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                            currentPage === page
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100"
                          }`}
                        >
                          {page}
                        </button>,
                      )

                      return acc
                    }, [])}

                  <button
                    onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                    disabled={currentPage === totalPages}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDeleteDialog
        target={deleteTarget}
        working={deleting}
        onCancel={cancelDelete}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

export default AdminBlogs
