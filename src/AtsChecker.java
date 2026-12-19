import java.io.*;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.w3c.dom.*;
import org.xml.sax.helpers.DefaultHandler;

/** A deterministic, explainable document-readiness heuristic, not an employer ATS simulation. */
final class AtsChecker {
    static final int VERSION = 1;
    private static final int MAX_TEXT = 100_000;
    private static final Pattern EMAIL = Pattern.compile("(?i)(?<![\\w.+-])[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+");
    private static final Pattern PHONE = Pattern.compile("(?<![\\p{L}\\p{N}])\\+?\\d[\\d ().-]{5,}\\d(?![\\p{L}\\p{N}])");
    private static final Map<String,Set<String>> SECTIONS = Map.of(
        "Experience",Set.of("experience","work experience","professional experience","employment","employment history","career history","work history","internships","clinical experience","research experience","professional background"),
        "Education",Set.of("education","educational background","academic background","academic qualifications","qualifications","academic history"),
        "Skills",Set.of("skills","technical skills","core skills","competencies","core competencies","expertise","technical proficiency","professional skills","key skills"),
        "Projects",Set.of("projects","personal projects","academic projects","selected projects","portfolio","research","research projects"),
        "Certifications",Set.of("certifications","certificates","licenses","licences","credentials","professional development","training"),
        "Summary",Set.of("summary","professional summary","profile","professional profile","objective","career objective","about me"),
        "Achievements",Set.of("achievements","awards","honors","honours","publications","volunteering","volunteer experience","activities")
    );
    record Check(String id,String group,String title,String status,int weight,double earned,String finding,String action) {}
    record Result(int version,String source,double earned,int assessed,int total,Integer score,int words,List<String> sections,List<String> fonts,
                  List<Check> checks,String preview,String caveat) {}
    private static final class Facts {
        String source, text = ""; Set<String> fonts=new TreeSet<>();
        int pages, emptyPages, textPages, geometryPages, tableCount, columnCount, textBoxCount, headerContactCount, fontRuns, tinyRuns;
        boolean geometryChecked, possibleColumns;
        Facts(String source){this.source=source;}
    }

    Result text(String text) {
        if(text==null || text.isBlank() || text.length()>MAX_TEXT) throw new IllegalArgumentException("Enter 1 to 100,000 characters of resume text.");
        Facts f=new Facts("text"); f.text=text.strip(); return evaluate(f);
    }
    Result file(byte[] data,String format) throws IOException {
        if(data==null||data.length==0||data.length>ResumeFileReader.MAX_BYTES) throw new IOException("Choose a non-empty PDF or DOCX file up to 5 MB.");
        Facts f=switch(format){
            case "pdf" -> pdf(data);
            case "docx" -> docx(data);
            default -> throw new IOException("Choose a PDF or DOCX file.");
        };
        if(f.text.length()>MAX_TEXT)throw new IOException("The extracted resume is too long (maximum 100,000 characters).");
        return evaluate(f);
    }
    private static Result evaluate(Facts f){
        var checks=new ArrayList<Check>();
        boolean file=!f.source.equals("text"), hasText=!f.text.isBlank(), pdf=f.source.equals("pdf"), docx=f.source.equals("docx");
        var sections=sections(f.text);
        int words=hasText?f.text.strip().split("\\s+").length:0;
        if(!file) unknown(checks,"selectable","Parsing","Selectable document text",20,"Pasted or saved text does not prove that the original file is readable.","Upload the actual PDF or DOCX.");
        else if(!hasText) add(checks,"selectable","Parsing","Selectable document text",20,"fail","No selectable body text was extracted.","Export an accessible, text-based document rather than an image or scan.");
        else if(pdf&&f.emptyPages>0) add(checks,"selectable","Parsing","Selectable document text",20,"warning",f.emptyPages+" of "+f.pages+" pages have no extracted text.","Check whether an image-only page contains essential information.");
        else add(checks,"selectable","Parsing","Selectable document text",20,"pass","Selectable body text was extracted"+(pdf?" from all "+f.pages+" pages.":"."),"Review the exported file's text after future edits.");
        if(!hasText){
            unknown(checks,"characters","Parsing","Text integrity",10,"No text to inspect.","Provide selectable text.");
            unknown(checks,"email","Contact","Email address",8,"No text to inspect.","Provide selectable text.");
            unknown(checks,"phone","Contact","Phone number",4,"No text to inspect.","Provide selectable text.");
            unknown(checks,"sections","Structure","Recognizable section headings",10,"No text to inspect.","Provide selectable text.");
            unknown(checks,"contactPlacement","Contact","Contact details near the top",7,"No text to inspect.","Provide selectable text.");
            unknown(checks,"length","Structure","Content volume",5,"No text to inspect.","Provide selectable text.");
        }else{
            long unusual=f.text.codePoints().filter(c->c==0xfffd || (Character.isISOControl(c)&&c!='\r'&&c!='\n'&&c!='\t') || Character.getType(c)==Character.PRIVATE_USE).count();
            add(checks,"characters","Parsing","Text integrity",10,unusual==0?"pass":"warning",unusual==0?"No replacement, private-use, or unexpected control characters found.":unusual+" potentially problematic characters found.","Check copied plain text; replace icon fonts, broken glyphs and decorative symbols where needed.");
            boolean email=EMAIL.matcher(f.text).find(), phone=phone(f.text);
            add(checks,"email","Contact","Email address",8,email?"pass":"warning",email?"An email-like address is detectable.":"No recognizable email address found.","Include a readable, professional email address where appropriate.");
            add(checks,"phone","Contact","Phone number",4,phone?"pass":"warning",phone?"A phone-like number is detectable.":"No recognizable phone number found.","Include a readable phone number if you want employers to contact you by phone.");
            String leading=f.text.substring(0,Math.min(f.text.length(),800));
            boolean early=EMAIL.matcher(leading).find()||phone(leading);
            add(checks,"contactPlacement","Contact","Contact details near the top",7,early?"pass":"warning",early?"Contact information appears in the first 800 extracted characters.":"No recognizable contact information near the start.","Place contact information in the document body near your name.");
            add(checks,"sections","Structure","Recognizable section headings",10,sections.size()>=2?"pass":"warning",sections.isEmpty()?"No standard English section headings detected.":sections.size()+" recognizable heading categories: "+String.join(", ",sections)+".","Use descriptive headings where applicable, such as Experience, Education, Projects or Skills; other languages and specialist CV headings may need manual review.");
            add(checks,"length","Structure","Content volume",5,words>=80?"pass":"warning",words+" whitespace-separated words extracted.","If important content is missing from extracted text, check the original file. Short resumes may be appropriate.");
        }
        if(!file || !hasText){
            unknown(checks,"columns","Layout","Column / reading order",12,"Layout could not be verified.","Upload a readable original PDF or DOCX.");
            unknown(checks,"tables","Layout","Tables",6,"Table structure could not be verified.","Upload a readable DOCX for a structural check.");
            unknown(checks,"boxes","Layout","Text boxes",5,"Text boxes could not be verified.","Upload a readable DOCX for a structural check.");
            unknown(checks,"headers","Layout","Contact in header / footer",5,"Header/footer structure could not be verified.","Upload a readable DOCX for a structural check.");
            unknown(checks,"font","Typography","Small text",8,"Font sizes could not be verified.","Upload the original file and review font sizes.");
        }else{
            if(docx){
                add(checks,"columns","Layout","Column / reading order",12,f.columnCount>0?"warning":"pass",f.columnCount>0?f.columnCount+" multi-column section definitions detected.":"No explicit multi-column section definitions found.","Prefer a simple one-column layout; review reading order manually.");
                add(checks,"tables","Layout","Tables",6,f.tableCount>0?"warning":"pass",f.tableCount>0?f.tableCount+" Word table elements detected.":"No Word tables detected in document body.","Move essential text out of layout tables into paragraphs or lists.");
                add(checks,"boxes","Layout","Text boxes",5,f.textBoxCount>0?"warning":"pass",f.textBoxCount>0?f.textBoxCount+" text-box elements detected.":"No Word text-box elements detected in document body.","Move essential text out of text boxes.");
                add(checks,"headers","Layout","Contact in header / footer",5,f.headerContactCount>0?"warning":"pass",f.headerContactCount>0?f.headerContactCount+" header/footer parts contain contact-like information.":"No recognizable contact information in inspected header/footer parts.","Keep essential contact details in the main document body, not only in a header/footer.");
            }else{
                if(f.geometryChecked)add(checks,"columns","Layout","Column / reading order",12,f.possibleColumns?"warning":"pass",f.possibleColumns?"Repeated horizontally separated text runs suggest columns or a table.":"No repeated wide text gaps detected on "+f.geometryPages+" page(s) checked by the PDF position heuristic.","Review the extracted text ordering; aligned dates and tables can cause false positives.");
                else unknown(checks,"columns","Layout","Column / reading order",12,"Insufficient positioned text to assess layout.","Review the PDF's text order manually.");
                unknown(checks,"tables","Layout","Tables",6,"PDF text positions cannot reliably identify original table elements.","Use a single-column layout and upload the original DOCX for a table check if available.");
                unknown(checks,"boxes","Layout","Text boxes",5,"PDF does not reliably retain original Word text-box semantics.","Inspect the original document for text boxes.");
                unknown(checks,"headers","Layout","Contact in header / footer",5,"PDF geometry does not identify original Word header/footer fields.","Ensure contact details are in the main body of the source document.");
            }
            if(f.fontRuns==0) unknown(checks,"font","Typography","Small text",8,"No explicit text sizes were available to this checker.","Review effective font sizes manually; inherited Word styles are not resolved.");
            else add(checks,"font","Typography","Small text",8,f.tinyRuns>0?"warning":"pass",f.tinyRuns+" of "+f.fontRuns+(pdf?" positioned text elements":" explicit font-size declarations")+" are below 8 pt.","Use readable body text; inspect inherited styles, footnotes and text at normal zoom.");
        }
        double earned=checks.stream().mapToDouble(Check::earned).sum();
        int assessed=checks.stream().filter(c->!c.status.equals("unknown")).mapToInt(Check::weight).sum();
        int total=checks.stream().mapToInt(Check::weight).sum();
        Integer score=assessed==0?null:(int)Math.round(earned*100/assessed);
        return new Result(VERSION,f.source,earned,assessed,total,score,words,sections,List.copyOf(f.fonts),List.copyOf(checks),f.text,
                "A heuristic estimate of checked formatting and parsing risks, not an employer ATS test or hiring prediction. Unchecked criteria are excluded. Job relevance is evaluated separately in Job match. English heading detection, PDF geometry and explicit fonts are approximate.");
    }
    private static void add(List<Check> checks,String id,String group,String title,int weight,String status,String finding,String action){
        checks.add(new Check(id,group,title,status,weight,status.equals("pass")?weight:status.equals("warning")?weight*.5:0,finding,action));
    }
    private static void unknown(List<Check> checks,String id,String group,String title,int weight,String finding,String action){
        add(checks,id,group,title,weight,"unknown",finding,action);
    }
    private static boolean phone(String text){
        var matcher=PHONE.matcher(text);
        while(matcher.find()){
            String raw=matcher.group().strip(), digits=raw.replaceAll("\\D","");
            if(digits.length()>=7&&digits.length()<=15&&!raw.matches("\\d{4}\\s*[-.]\\s*\\d{4}")&&!raw.matches("\\d{1,4}[.\\-]\\d{1,2}[.\\-]\\d{2,4}"))return true;
        }
        return false;
    }
    private static List<String> sections(String text){
        Set<String> found=new TreeSet<>();
        for(String line:text.split("\\R")){
            String heading=line.strip().toLowerCase(Locale.ROOT).replaceFirst("[:：]$","").replaceAll("\\s+"," ");
            SECTIONS.forEach((label,aliases)->{if(aliases.contains(heading))found.add(label);});
        }
        return List.copyOf(found);
    }
    private static Facts pdf(byte[] bytes)throws IOException{
        Facts f=new Facts("pdf");
        try(PDDocument document=Loader.loadPDF(bytes)){
            if(document.isEncrypted()||!document.getCurrentAccessPermission().canExtractContent())throw new IOException("Use an unlocked PDF for ATS analysis.");
            f.pages=document.getNumberOfPages(); if(f.pages<1||f.pages>50)throw new IOException("Choose a PDF with 1 to 50 pages.");
            LayoutStripper stripper=new LayoutStripper(f); stripper.setSortByPosition(true);
            f.text=stripper.getText(document).strip(); f.emptyPages=f.pages-f.textPages;
        }
        return f;
    }
    private record Glyph(float left,float right){}
    private static final class LayoutStripper extends PDFTextStripper {
        private final Facts f;
        private final Map<Integer,List<Glyph>> bands=new HashMap<>();
        private float width;
        private int visible, positions;
        LayoutStripper(Facts f)throws IOException{this.f=f;}
        @Override protected void startPage(PDPage page)throws IOException{
            super.startPage(page); bands.clear();visible=0;positions=0;
            width=page.getRotation()%180==0?page.getCropBox().getWidth():page.getCropBox().getHeight();
        }
        @Override protected void processTextPosition(TextPosition p){
            super.processTextPosition(p);
            String text=p.getUnicode(); if(text==null||text.isBlank())return;
            visible+=text.length(); if(p.getFont()!=null&&f.fonts.size()<60){String name=p.getFont().getName();if(name!=null&&!name.isBlank()&&name.length()<=100)f.fonts.add(name.replaceFirst("^[A-Z]{6}\\+",""));} if(p.getFontSizeInPt()>0){f.fontRuns++;if(p.getFontSizeInPt()<8)f.tinyRuns++;}
            if(++positions<=100_000&&Float.isFinite(p.getXDirAdj())&&Float.isFinite(p.getYDirAdj())){
                int row=Math.round(p.getYDirAdj()/5f);
                bands.computeIfAbsent(row,k->new ArrayList<>()).add(new Glyph(p.getXDirAdj(),p.getXDirAdj()+p.getWidthDirAdj()));
            }
        }
        @Override protected void endPage(PDPage page)throws IOException{
            if(visible>0)f.textPages++;
            if(bands.size()>=5&&positions<=100_000&&width>0){
                f.geometryChecked=true; f.geometryPages++;
                Map<Integer,Integer> gaps=new HashMap<>();
                for(List<Glyph> glyphs:bands.values()){
                    glyphs.sort(Comparator.comparingDouble(Glyph::left)); if(glyphs.size()<18)continue;
                    float end=glyphs.get(0).right;
                    for(int i=1;i<glyphs.size();i++){
                        Glyph g=glyphs.get(i);
                        if(i>=7&&glyphs.size()-i>=10&&g.left-end>width*.06&&g.left>width*.27&&g.left<width*.85){
                            int bin=Math.round((end+g.left)/2/Math.max(1f,width*.08f));
                            if(gaps.merge(bin,1,Integer::sum)>=5)f.possibleColumns=true;
                            break;
                        }
                        end=Math.max(end,g.right);
                    }
                }
            }
            super.endPage(page);
        }
    }
    private static Facts docx(byte[] bytes)throws IOException{
        Facts f=new Facts("docx");
        try { f.text=new ResumeFileReader().read(bytes,"docx"); }
        catch(IOException e){if(e.getMessage()==null||!e.getMessage().startsWith("No selectable text"))throw e;}
        boolean found=false; int remaining=16*1024*1024, entries=0;
        try(ZipInputStream zip=new ZipInputStream(new ByteArrayInputStream(bytes))){
            for(ZipEntry entry;(entry=zip.getNextEntry())!=null;){
                if(++entries>2000)throw new IOException("The Word document contains too many parts.");
                String name=entry.getName(); boolean main=name.equals("word/document.xml");
                boolean header=name.matches("word/(header|footer)[0-9]+\\.xml");
                int limit=Math.min(remaining,main||header?2*1024*1024:remaining);
                byte[] part=zip.readNBytes(limit+1); if(part.length>limit)throw new IOException("The Word document is too large to inspect.");
                remaining-=part.length;
                if(!main&&!header)continue;
                Document doc=parse(part);
                if(main){
                    if(found)throw new IOException("Duplicate document parts are not supported."); found=true;
                    f.tableCount=elements(doc,"tbl").size(); f.textBoxCount=elements(doc,"txbxContent").size();
                    for(Element col:elements(doc,"cols")){
                        String value=attribute(col,"num");
                        try{if(Integer.parseInt(value)>1)f.columnCount++;}catch(NumberFormatException ignored){}
                        if(value.isEmpty()&&col.getElementsByTagNameNS("*","col").getLength()>1)f.columnCount++;
                    }
                    for(Element font:elements(doc,"rFonts")){for(String attr:List.of("ascii","hAnsi","eastAsia","cs")){String family=attribute(font,attr);if(!family.isBlank()&&family.length()<=100&&f.fonts.size()<60)f.fonts.add(family);}} for(Element size:elements(doc,"sz")){
                        try{int halfPoints=Integer.parseInt(attribute(size,"val"));if(halfPoints>0){f.fontRuns++;if(halfPoints<16)f.tinyRuns++;}}catch(NumberFormatException ignored){}
                    }
                }else{
                    StringBuilder text=new StringBuilder();
                    for(Element t:elements(doc,"t"))text.append(t.getTextContent()).append(' ');
                    if(EMAIL.matcher(text).find()||phone(text.toString()))f.headerContactCount++;
                }
            }
        }
        if(!found)throw new IOException("No Word document body was found.");
        return f;
    }
    private static Document parse(byte[] xml)throws IOException{
        try{
            DocumentBuilderFactory factory=DocumentBuilderFactory.newInstance();factory.setNamespaceAware(true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
            factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD,"");factory.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA,"");
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING,true);factory.setExpandEntityReferences(false);
            var builder=factory.newDocumentBuilder();builder.setErrorHandler(new DefaultHandler());
            return builder.parse(new ByteArrayInputStream(xml));
        }catch(Exception e){throw new IOException("Could not inspect the Word document structure.",e);}
    }
    private static boolean word(String ns){return "http://schemas.openxmlformats.org/wordprocessingml/2006/main".equals(ns)||"http://purl.oclc.org/ooxml/wordprocessingml/main".equals(ns);}
    private static List<Element> elements(Document doc,String local){
        List<Element> output=new ArrayList<>(); var nodes=doc.getElementsByTagNameNS("*",local);
        for(int i=0;i<nodes.getLength();i++){Element e=(Element)nodes.item(i);if(word(e.getNamespaceURI()))output.add(e);}
        return output;
    }
    private static String attribute(Element e,String name){return e.getAttributeNS(e.getNamespaceURI(),name);}
}
