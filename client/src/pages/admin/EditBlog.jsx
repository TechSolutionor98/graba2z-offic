"use client"

import { useState, useEffect } from "react"
import { useParams, useNavigate } from "react-router-dom"
import { useToast } from "../../context/ToastContext"
import AdminSidebar from "../../components/admin/AdminSidebar"
import ImageUpload from "../../components/ImageUpload"
import TipTapEditor from "../../components/TipTapEditor"
import { ArrowLeft, User, Clock, Tag, Save } from "lucide-react"
import axios from "axios"

import config from "../../config/config"

// One set of field styles for the whole form: tighter than the old layout, so
// the form fits in far less vertical space.
const cardClass = "rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
const headingClass = "mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500"
const labelClass = "mb-1 block text-sm font-medium text-gray-700"
const inputClass =
  "w-full rounded-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
const checkboxClass = "h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"

const EditBlog = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [categories, setCategories] = useState([])
  const [topics, setTopics] = useState([])
  const [brands, setBrands] = useState([])

  const [formData, setFormData] = useState({
    blogName: "",
    title: "",
    slug: "",
    status: "draft",
    featured: false,
    trending: false,
    blogCategory: "",
    topic: "",
    brand: "",
    mainImage: "",
    additionalImage: "",
    readMinutes: 5,
    postedBy: "",
    description: "",
    metaTitle: "",
    metaDescription: "",
    schema: "",
    tags: [],
    autoTranslateArabic: true,
  })

  useEffect(() => {
    fetchBlogData()
    fetchAllData()
  }, [id])

  const fetchBlogData = async () => {
    try {
      const token = localStorage.getItem("adminToken")
      
      if (!id) {
        console.error("No blog ID provided")
        showToast("No blog ID provided", "error")
        navigate("/admin/blogs")
        return
      }
      
      console.log("Fetching blog with ID:", id) // Debug log
      
      const response = await axios.get(`${config.API_URL}/api/blogs/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      })

      const blog = response.data
      console.log("Fetched blog data:", blog) // Debug log

      setFormData({
        blogName: blog.blogName || blog.title || "",
        title: blog.title || "",
        slug: blog.slug || "",
        status: blog.status || "draft",
        featured: blog.featured || false,
        trending: blog.trending || false,
        blogCategory: blog.blogCategory?._id || "",
        topic: blog.topic?._id || "",
        brand: blog.brand?._id || "",
        mainImage: blog.mainImage || blog.featuredImage || "",
        additionalImage: blog.additionalImage || "",
        readMinutes: blog.readMinutes || 5,
        postedBy: blog.postedBy || blog.author || "Mr FZ",
        description: blog.description || blog.content || "",
        metaTitle: blog.metaTitle || "",
        metaDescription: blog.metaDescription || "",
        schema: blog.schema || "",
        tags: Array.isArray(blog.tags) ? blog.tags : blog.tags ? blog.tags.split(",").map((tag) => tag.trim()) : [],
        autoTranslateArabic: true,
      })
    } catch (error) {
      console.error("Error fetching blog:", error)
      showToast("Failed to fetch blog data", "error")
      navigate("/admin/blogs")
    }
  }

  const fetchAllData = async () => {
    try {
      const token = localStorage.getItem("adminToken")
      const headers = { Authorization: `Bearer ${token}` }

      const [categoriesRes, topicsRes, brandsRes] = await Promise.allSettled([
        axios.get(`${config.API_URL}/api/blog-categories`, { headers }),
        axios.get(`${config.API_URL}/api/blog-topics`, { headers }),
        axios.get(`${config.API_URL}/api/blog-brands`, { headers }),
      ])

      if (categoriesRes.status === "fulfilled") {
        const categoryData = categoriesRes.value.data
        setCategories(Array.isArray(categoryData) ? categoryData : categoryData.blogCategories || categoryData.data || [])
      }

      if (topicsRes.status === "fulfilled") {
        const topicData = topicsRes.value.data
        setTopics(Array.isArray(topicData) ? topicData : topicData.data || [])
      }

      if (brandsRes.status === "fulfilled") {
        const brandData = brandsRes.value.data
        setBrands(Array.isArray(brandData) ? brandData : brandData.blogBrands || brandData.data || [])
      }
    } catch (error) {
      console.error("Error fetching data:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))

    // Auto-generate slug from title
    if (name === "title") {
      const slug = value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
      setFormData((prev) => ({ ...prev, slug }))
    }
  }

  const handleMainImageUpload = (imageUrl) => {
    setFormData((prev) => ({ ...prev, mainImage: imageUrl }))
  }

  const handleAdditionalImageUpload = (imageUrl) => {
    setFormData((prev) => ({ ...prev, additionalImage: imageUrl }))
  }

  const handleDescriptionChange = (content) => {
    setFormData((prev) => ({ ...prev, description: content }))
  }

  const handleTagsChange = (e) => {
    const tags = e.target.value
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag)
    setFormData((prev) => ({ ...prev, tags }))
  }

  const validateForm = () => {
    const errors = []

    if (!formData.title.trim()) {
      errors.push("Title is required")
    }
    if (!formData.blogCategory) {
      errors.push("Blog Category is required")
    }
    if (!formData.postedBy.trim()) {
      errors.push("Posted By is required")
    }
    if (!formData.description.trim()) {
      errors.push("Description is required")
    }

    return errors
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)

    try {
      // Validate form
      const validationErrors = validateForm()
      if (validationErrors.length > 0) {
        showToast(validationErrors.join(", "), "error")
        setSaving(false)
        return
      }

      const token = localStorage.getItem("adminToken")
      if (!token) {
        showToast("Please login as admin first", "error")
        navigate("/grabiansadmin/login")
        return
      }

      const blogData = {
        blogName: formData.blogName.trim(),
        title: formData.title.trim(),
        slug: formData.slug.trim(),
        status: formData.status,
        featured: formData.featured,
        trending: formData.trending,
        blogCategory: formData.blogCategory,
        topic: formData.topic || null,
        brand: formData.brand || null,
        mainImage: formData.mainImage,
        additionalImage: formData.additionalImage,
        readMinutes: Number(formData.readMinutes) || 5,
        postedBy: formData.postedBy.trim(),
        description: formData.description.trim(),
        metaTitle: formData.metaTitle.trim(),
        metaDescription: formData.metaDescription.trim(),
        schema: formData.schema,
        tags: formData.tags,
        autoTranslateArabic: formData.autoTranslateArabic,
      }

      console.log("Updating blog data:", blogData) // Debug log

      await axios.put(`${config.API_URL}/api/blogs/${id}`, blogData, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
      })

      showToast("Blog updated successfully!", "success")
      navigate("/admin/blogs")
    } catch (error) {
      console.error("Error updating blog:", error)
      const errorMessage = error.response?.data?.message || error.message || "Failed to update blog"
      showToast(errorMessage, "error")
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-screen bg-gray-100">
        <AdminSidebar />
        <div className="flex-1 ml-64 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
            <p className="mt-4 text-gray-600">Loading blog...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-gray-100">
      <AdminSidebar />
      <div className="flex-1 ml-64 overflow-auto">
        <form onSubmit={handleSubmit}>
          {/* Header: stays in view, so Update is always one click away */}
          <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3 lg:px-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <button
                  type="button"
                  onClick={() => navigate("/admin/blogs")}
                  className="flex items-center gap-1 hover:text-blue-600"
                >
                  <ArrowLeft size={14} />
                  Blogs
                </button>
                <span>/</span>
                <span className="text-gray-700">Edit Blog</span>
              </div>
              <h1 className="truncate text-xl font-bold text-gray-900">Edit Blog</h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate("/admin/blogs")}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save size={16} />
                {saving ? "Updating..." : "Update Blog"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 p-4 lg:p-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Main column: what the reader sees */}
            <div className="min-w-0 space-y-4">
              <div className={cardClass}>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className={labelClass}>
                      Blog Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="blogName"
                      value={formData.blogName}
                      onChange={handleChange}
                      className={inputClass}
                      placeholder="Enter blog name"
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Blog Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      name="title"
                      value={formData.title}
                      onChange={handleChange}
                      className={inputClass}
                      placeholder="Enter blog title"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className={labelClass}>
                      Slug <span className="text-red-500">*</span>
                    </label>
                    <div className="flex">
                      <span className="inline-flex items-center rounded-l-md border border-r-0 border-gray-300 bg-gray-50 px-3 text-sm text-gray-500">
                        /
                      </span>
                      <input
                        type="text"
                        name="slug"
                        value={formData.slug}
                        onChange={handleChange}
                        className="flex-1 rounded-r-md border border-gray-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="blog-url-slug"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className={cardClass}>
                <label className={labelClass}>
                  Description <span className="text-red-500">*</span>
                </label>
                <TipTapEditor
                  content={formData.description}
                  onChange={handleDescriptionChange}
                  placeholder="Write your blog content here..."
                  enableYoutube
                  maxHeight="62vh"
                />
              </div>

              <div className={cardClass}>
                <h2 className={headingClass}>SEO</h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className={labelClass}>Meta Title</label>
                    <input
                      type="text"
                      name="metaTitle"
                      value={formData.metaTitle}
                      onChange={handleChange}
                      className={inputClass}
                      placeholder="SEO title for search engines"
                      maxLength="60"
                    />
                    <p className="mt-1 text-xs text-gray-500">{formData.metaTitle.length}/60 characters</p>
                  </div>

                  <div>
                    <label className={labelClass}>Meta Description</label>
                    <textarea
                      name="metaDescription"
                      value={formData.metaDescription}
                      onChange={handleChange}
                      rows={2}
                      className={inputClass}
                      placeholder="Brief description for search engines"
                      maxLength="160"
                    />
                    <p className="mt-1 text-xs text-gray-500">{formData.metaDescription.length}/160 characters</p>
                  </div>
                </div>

                {/* Rarely edited and tall, so it stays folded until asked for. */}
                <details className="mt-3 rounded-md border border-gray-200">
                  <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-gray-700">
                    Schema Markup (JSON-LD)
                    <span className="ml-2 text-xs font-normal text-gray-500">
                      {formData.schema.trim() ? "added" : "none"}
                    </span>
                  </summary>
                  <div className="border-t border-gray-200 p-3">
                    <textarea
                      name="schema"
                      value={formData.schema}
                      onChange={handleChange}
                      rows={8}
                      className={`${inputClass} font-mono`}
                      placeholder='<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "Your Article Title"
}
</script>'
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      Add custom HTML/JS schema markup for enhanced SEO. Paste your script tags directly - they will be injected into the page head for Google to detect.
                    </p>
                  </div>
                </details>
              </div>
            </div>

            {/* Side column: settings */}
            <div className="space-y-4">
              <div className={cardClass}>
                <h2 className={headingClass}>Publish</h2>
                <label className={labelClass}>
                  Status <span className="text-red-500">*</span>
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className={inputClass}
                  required
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>

                <div className="mt-3 space-y-2">
                  <label
                    className="flex cursor-pointer items-center gap-2"
                    title="Featured blogs will appear in the hero slider on the blogs home page"
                  >
                    <input
                      type="checkbox"
                      name="featured"
                      checked={formData.featured}
                      onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                      className={checkboxClass}
                    />
                    <span className="text-sm text-gray-700">
                      ⭐ Featured <span className="text-xs text-gray-500">(hero slider)</span>
                    </span>
                  </label>

                  <label
                    className="flex cursor-pointer items-center gap-2"
                    title='Trending blogs will appear in the "Trending This Week" section'
                  >
                    <input
                      type="checkbox"
                      name="trending"
                      checked={formData.trending}
                      onChange={(e) => setFormData({ ...formData, trending: e.target.checked })}
                      className={checkboxClass}
                    />
                    <span className="text-sm text-gray-700">
                      🔥 Trending <span className="text-xs text-gray-500">(trending section)</span>
                    </span>
                  </label>

                  <label
                    className="flex cursor-pointer items-center gap-2"
                    title="When enabled, saving this blog also stores Arabic fields in DB for instant Arabic rendering."
                  >
                    <input
                      type="checkbox"
                      name="autoTranslateArabic"
                      checked={formData.autoTranslateArabic}
                      onChange={(e) => setFormData({ ...formData, autoTranslateArabic: e.target.checked })}
                      className={checkboxClass}
                    />
                    <span className="text-sm text-gray-700">Auto translate &amp; save Arabic</span>
                  </label>
                </div>
              </div>

              <div className={cardClass}>
                <h2 className={headingClass}>Details</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <label className={labelClass}>
                      Blog Category <span className="text-red-500">*</span>
                    </label>
                    <select
                      name="blogCategory"
                      value={formData.blogCategory}
                      onChange={handleChange}
                      className={inputClass}
                      required
                    >
                      <option value="">Select Blog Category</option>
                      {categories.map((category) => (
                        <option key={category._id} value={category._id}>
                          {category.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Topic</label>
                    <select name="topic" value={formData.topic} onChange={handleChange} className={inputClass}>
                      <option value="">Select Topic</option>
                      {topics.map((topic) => (
                        <option key={topic._id} value={topic._id}>
                          {topic.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Brand</label>
                    <select name="brand" value={formData.brand} onChange={handleChange} className={inputClass}>
                      <option value="">Select Brand</option>
                      {brands.map((brand) => (
                        <option key={brand._id} value={brand._id}>
                          {brand.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Posted By <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="absolute left-2.5 top-1/2 -translate-y-1/2 transform text-gray-400" size={14} />
                      <input
                        type="text"
                        name="postedBy"
                        value={formData.postedBy}
                        onChange={handleChange}
                        className={`${inputClass} pl-8`}
                        placeholder="Author name"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Read Minutes <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Clock className="absolute left-2.5 top-1/2 -translate-y-1/2 transform text-gray-400" size={14} />
                      <input
                        type="number"
                        name="readMinutes"
                        value={formData.readMinutes}
                        onChange={handleChange}
                        className={`${inputClass} pl-8`}
                        placeholder="5"
                        min="1"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className={cardClass}>
                <h2 className={headingClass}>Images</h2>
                <div className="space-y-3">
                  <ImageUpload
                    compact
                    label="Main Image"
                    currentImage={formData.mainImage}
                    onImageUpload={handleMainImageUpload}
                  />
                  <ImageUpload
                    compact
                    label="Additional Image"
                    currentImage={formData.additionalImage}
                    onImageUpload={handleAdditionalImageUpload}
                  />
                </div>
              </div>

              <div className={cardClass}>
                <label className={labelClass}>
                  Tags
                  <span className="ml-2 text-xs font-normal text-gray-500">(comma separated)</span>
                </label>
                <div className="relative">
                  <Tag className="absolute left-2.5 top-2.5 text-gray-400" size={14} />
                  <textarea
                    onChange={handleTagsChange}
                    value={formData.tags.join(", ")}
                    rows={2}
                    className={`${inputClass} pl-8`}
                    placeholder="technology, web development, programming"
                  />
                </div>
                {formData.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {formData.tags.map((tag, index) => (
                      <span key={index} className="rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-800">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}

export default EditBlog
